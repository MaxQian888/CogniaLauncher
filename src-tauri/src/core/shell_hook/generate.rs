use super::types::*;
use crate::config::manifest::{EnvVar, Manifest};
use indexmap::IndexMap;
use crate::core::environment::EnvironmentManager;
use crate::core::manifest_trust::{
    canonical_manifest_path, manifest_has_security_content, manifest_security_hash,
    manifest_security_summary, TrustRegistry, TrustStatus,
};
use crate::platform::env::{
    current_platform, parse_env_file, render_shell_variable_command, EnvModifications, ShellType,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Manifest platform-overlay key for the running OS (`windows`/`macos`/`linux`),
/// matching `manifest_engine`'s convention.
fn current_platform_key() -> String {
    format!("{:?}", current_platform()).to_lowercase()
}

/// Internal restore record encoded into `__COGNIA_DIFF`. Captures the clean
/// pre-activation PATH and the prior values of every variable the activation
/// overwrote, so the hook can rebuild from a clean base on every directory
/// change (direnv model).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct ActivationDiff {
    dir: String,
    base_path: String,
    /// key -> prior value (None means the variable was unset before activation).
    vars: HashMap<String, Option<String>>,
    /// Pin files that produced this activation, with their mtime (unix secs) at
    /// activation time — so editing a pin file in the active dir re-triggers
    /// activation without a `cd` out/in (direnv mtime model).
    #[serde(default)]
    pins: Vec<(String, u64)>,
}

/// Last-modified time of `path` in whole unix seconds (0 if unavailable).
fn file_mtime_secs(path: &Path) -> u64 {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn encode_diff(diff: &ActivationDiff) -> String {
    serde_json::to_string(diff)
        .map(|json| hex::encode(json.as_bytes()))
        .unwrap_or_default()
}

fn decode_diff(token: &str) -> Option<ActivationDiff> {
    let bytes = hex::decode(token).ok()?;
    let json = String::from_utf8(bytes).ok()?;
    serde_json::from_str(&json).ok()
}

/// Whether automatic prompt/`cd` activation is supported for this shell.
pub fn is_supported(shell: ShellType) -> bool {
    matches!(
        shell,
        ShellType::Bash | ShellType::Zsh | ShellType::Fish | ShellType::PowerShell
    )
}

fn render_unset_var(shell: ShellType, key: &str) -> String {
    match shell {
        ShellType::Fish => format!("set -e {}", key),
        ShellType::PowerShell => {
            format!("Remove-Item Env:{} -ErrorAction SilentlyContinue", key)
        }
        _ => format!("unset {}", key),
    }
}

fn render_set_var(shell: ShellType, key: &str, value: &str) -> Option<String> {
    render_shell_variable_command(shell.id(), key, value)
}

fn path_list_sep(shell: ShellType) -> &'static str {
    match shell {
        ShellType::PowerShell | ShellType::Cmd => ";",
        _ => ":",
    }
}

/// Path to the executable the hook should call back into. Baked into the
/// generated snippet so it does not depend on `cognia` being on PATH.
fn exe_path() -> String {
    std::env::current_exe()
        .ok()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|| "cognia".to_string())
}

/// Generate the fenced rc-file snippet that wires the hook into a shell.
pub fn hook_snippet(shell: ShellType) -> HookSnippet {
    let exe = exe_path();
    let id = shell.id();
    let body = match shell {
        ShellType::Bash => format!(
            "__cognia_hook() {{\n  eval \"$(\"{exe}\" hook resolve --shell {id} --cwd \"$PWD\" 2>/dev/null)\"\n}}\ncase \";${{PROMPT_COMMAND:-}};\" in\n  *\";__cognia_hook;\"*) ;;\n  *) PROMPT_COMMAND=\"__cognia_hook;${{PROMPT_COMMAND:-}}\" ;;\nesac",
            exe = exe,
            id = id
        ),
        ShellType::Zsh => format!(
            "__cognia_hook() {{\n  eval \"$(\"{exe}\" hook resolve --shell {id} --cwd \"$PWD\" 2>/dev/null)\"\n}}\ntypeset -ag precmd_functions\nif [[ -z ${{precmd_functions[(r)__cognia_hook]}} ]]; then\n  precmd_functions+=(__cognia_hook)\nfi",
            exe = exe,
            id = id
        ),
        ShellType::Fish => format!(
            "function __cognia_hook --on-variable PWD\n    \"{exe}\" hook resolve --shell {id} --cwd \"$PWD\" 2>/dev/null | source\nend\n__cognia_hook",
            exe = exe,
            id = id
        ),
        ShellType::PowerShell => format!(
            "function global:__cognia_hook {{\n  $script = & \"{exe}\" hook resolve --shell {id} --cwd $PWD.Path 2>$null\n  if ($script) {{ Invoke-Expression $script }}\n}}\nif (-not (Test-Path Function:\\__cognia_prompt_orig)) {{\n  Copy-Item Function:\\prompt Function:\\__cognia_prompt_orig\n}}\nfunction global:prompt {{\n  __cognia_hook\n  __cognia_prompt_orig\n}}",
            exe = exe,
            id = id
        ),
        _ => String::new(),
    };

    let snippet = if body.is_empty() {
        String::new()
    } else {
        format!("{}\n{}\n{}", HOOK_MARKER_BEGIN, body, HOOK_MARKER_END)
    };

    HookSnippet {
        shell: id.to_string(),
        snippet,
        marker_begin: HOOK_MARKER_BEGIN.to_string(),
        marker_end: HOOK_MARKER_END.to_string(),
    }
}

/// Resolve the activation script for `cwd`, honoring the inherited shell state
/// (`COGNIA_ACTIVE_DIR` / `__COGNIA_DIFF`). Activates ALL environments detected
/// for the directory simultaneously, folds in a *trusted* cognia.toml `[env]`
/// block, and emits a single eval-able script. A directory whose cognia.toml
/// declares an untrusted (or since-edited) security surface is NOT activated —
/// the output carries a `trust_required` prompt and only deactivates any prior
/// activation (direnv / mise trust model).
pub async fn resolve_hook_output(
    shell: ShellType,
    cwd: &Path,
    manager: &EnvironmentManager,
) -> HookResolveOutput {
    let id = shell.id().to_string();
    let cwd_str = cwd.to_string_lossy().to_string();

    let active_dir = std::env::var(ACTIVE_DIR_VAR).ok().filter(|s| !s.is_empty());
    let prior_diff = std::env::var(DIFF_VAR).ok().and_then(|t| decode_diff(&t));

    // Trust gate: only cognia.toml can inject arbitrary `[env]` vars or run
    // hooks, so it is the sole source requiring a trust grant. Plain version
    // files (.nvmrc, .python-version, .tool-versions, …) only select already-
    // installed runtimes — no code-execution vector — and activate freely.
    let mut trusted_manifest: Option<(Manifest, PathBuf)> = None;
    if let Some(manifest_path) = Manifest::find_manifest(cwd) {
        if let Ok(manifest) = Manifest::load(&manifest_path).await {
            if manifest_has_security_content(&manifest) {
                let registry = TrustRegistry::load().await.unwrap_or_default();
                let canonical = canonical_manifest_path(&manifest_path);
                match registry.evaluate(&canonical, &manifest, false) {
                    TrustStatus::Trusted => trusted_manifest = Some((manifest, manifest_path)),
                    status => {
                        return untrusted_output(
                            shell, &id, &manifest, canonical, status, &prior_diff,
                        );
                    }
                }
            } else {
                trusted_manifest = Some((manifest, manifest_path));
            }
        }
    }

    // Fast path: the directory is already active. Skip re-activation UNLESS a
    // pin file changed on disk since activation (direnv mtime reload), so an
    // edit to `.nvmrc`/`cognia.toml`/etc. in the active dir takes effect on the
    // next prompt without a `cd` out/in. (The cognia.toml mtime is always one
    // of the tracked pins, so editing `[env]`/`[hooks]` re-runs the trust gate.)
    if active_dir.as_deref() == Some(cwd_str.as_str()) {
        let pins_unchanged = prior_diff
            .as_ref()
            .map(|d| {
                d.pins
                    .iter()
                    .all(|(path, stamp)| file_mtime_secs(Path::new(path)) == *stamp)
            })
            .unwrap_or(true);
        if pins_unchanged {
            return HookResolveOutput {
                shell: id,
                script: String::new(),
                active_dir,
                activated: Vec::new(),
                trust_required: None,
            };
        }
    }

    // Reconstruct the clean (pre-activation) PATH.
    let clean_path = prior_diff
        .as_ref()
        .map(|d| d.base_path.clone())
        .unwrap_or_else(|| std::env::var("PATH").unwrap_or_default());

    let (mut mods, detected) = manager
        .get_merged_modifications_for_dir(cwd)
        .await
        .unwrap_or_else(|_| (EnvModifications::new(), Vec::new()));

    // Fold the trusted manifest's `[env]` block (static vars + dotenv files +
    // PATH additions) into the modifications.
    let mut manifest_pin: Option<String> = None;
    let mut env_applied = false;
    let mut env_warnings: Vec<String> = Vec::new();
    if let Some((manifest, manifest_path)) = &trusted_manifest {
        manifest_pin = Some(manifest_path.to_string_lossy().to_string());
        let project_dir = manifest_path.parent().unwrap_or(cwd);
        let result = apply_manifest_env(&mut mods, manifest, project_dir, cwd).await;
        env_applied = result.applied;
        env_warnings = result.warnings;
    }

    let mut lines: Vec<String> = Vec::new();
    // Surface any `[env]` template/exec failures as non-fatal stderr notices.
    for warning in &env_warnings {
        lines.push(render_notice(shell, &format!("cognia: {}", warning)));
    }

    // 1. Undo the prior activation's variable changes (restore prev / unset).
    if let Some(diff) = &prior_diff {
        for (key, prev) in &diff.vars {
            match prev {
                Some(value) => {
                    if let Some(cmd) = render_set_var(shell, key, value) {
                        lines.push(cmd);
                    }
                }
                None => lines.push(render_unset_var(shell, key)),
            }
        }
    }

    // Activation happens when there is any environment to activate OR the
    // trusted manifest contributed env side effects (an `[env]`-only project).
    let has_activation = !detected.is_empty()
        || !mods.set_variables.is_empty()
        || !mods.unset_variables.is_empty()
        || !mods.path_prepend.is_empty()
        || !mods.path_append.is_empty();

    if !has_activation {
        // Left every tracked project: restore clean PATH and clear markers.
        if let Some(cmd) = render_set_var(shell, "PATH", &clean_path) {
            lines.push(cmd);
        }
        lines.push(render_unset_var(shell, ACTIVE_DIR_VAR));
        lines.push(render_unset_var(shell, DIFF_VAR));
        return HookResolveOutput {
            shell: id,
            script: lines.join("\n"),
            active_dir: None,
            activated: Vec::new(),
            trust_required: None,
        };
    }

    // 2. Rebuild PATH from the clean base + this directory's prepends/appends.
    let sep = path_list_sep(shell);
    let mut path_parts: Vec<String> = mods
        .path_prepend
        .iter()
        .map(|p| p.display().to_string())
        .collect();
    if !clean_path.is_empty() {
        path_parts.push(clean_path.clone());
    }
    for p in &mods.path_append {
        path_parts.push(p.display().to_string());
    }
    let new_path = path_parts.join(sep);
    if let Some(cmd) = render_set_var(shell, "PATH", &new_path) {
        lines.push(cmd);
    }

    // 3. Apply this directory's variables, capturing their clean prior values.
    let mut new_vars: HashMap<String, Option<String>> = HashMap::new();
    for (key, value) in &mods.set_variables {
        let prev = prior_diff
            .as_ref()
            .and_then(|d| d.vars.get(key).cloned())
            .unwrap_or_else(|| std::env::var(key).ok());
        new_vars.insert(key.clone(), prev);
        if let Some(cmd) = render_set_var(shell, key, value) {
            lines.push(cmd);
        }
    }
    for key in &mods.unset_variables {
        new_vars
            .entry(key.clone())
            .or_insert_with(|| std::env::var(key).ok());
        lines.push(render_unset_var(shell, key));
    }

    // 4. Persist the new activation markers, stamping each pin file's mtime so
    //    a later in-place edit re-triggers activation. The manifest itself is
    //    always tracked so editing its `[env]`/`[hooks]` re-runs the trust gate.
    let mut pins: Vec<(String, u64)> = detected
        .iter()
        .filter_map(|d| {
            d.source_path
                .as_ref()
                .map(|p| (p.to_string_lossy().to_string(), file_mtime_secs(p)))
        })
        .collect();
    if let Some(manifest_pin) = &manifest_pin {
        if !pins.iter().any(|(path, _)| path == manifest_pin) {
            pins.push((
                manifest_pin.clone(),
                file_mtime_secs(Path::new(manifest_pin)),
            ));
        }
    }
    let new_diff = ActivationDiff {
        dir: cwd_str.clone(),
        base_path: clean_path,
        vars: new_vars,
        pins,
    };
    if let Some(cmd) = render_set_var(shell, ACTIVE_DIR_VAR, &cwd_str) {
        lines.push(cmd);
    }
    if let Some(cmd) = render_set_var(shell, DIFF_VAR, &encode_diff(&new_diff)) {
        lines.push(cmd);
    }

    let mut activated: Vec<String> = detected
        .iter()
        .map(|d| format!("{}@{}", d.env_type, d.version))
        .collect();
    if env_applied {
        activated.push("cognia.toml [env]".to_string());
    }

    HookResolveOutput {
        shell: id,
        script: lines.join("\n"),
        active_dir: Some(cwd_str),
        activated,
        trust_required: None,
    }
}

/// Build the deactivate-and-notify output for an untrusted directory: restore
/// the prior activation (if any) and emit a stderr notice, applying NONE of the
/// directory's security surface.
fn untrusted_output(
    shell: ShellType,
    id: &str,
    manifest: &Manifest,
    canonical: String,
    status: TrustStatus,
    prior_diff: &Option<ActivationDiff>,
) -> HookResolveOutput {
    let summary = manifest_security_summary(manifest);
    let reason = match status {
        TrustStatus::Changed => "changed",
        _ => "needs_confirm",
    }
    .to_string();
    let prompt = ProjectTrustPrompt {
        manifest_path: canonical,
        security_hash: manifest_security_hash(manifest),
        reason: reason.clone(),
        commands: summary.commands,
        env_keys: summary.env_keys,
        unset_keys: summary.unset_keys,
        templated_keys: summary.templated_keys,
        exec_keys: summary.exec_keys,
        dotenv_files: summary.dotenv_files,
        path_additions: summary.path_additions,
    };

    let mut lines: Vec<String> = Vec::new();
    if let Some(diff) = prior_diff {
        for (key, prev) in &diff.vars {
            match prev {
                Some(value) => {
                    if let Some(cmd) = render_set_var(shell, key, value) {
                        lines.push(cmd);
                    }
                }
                None => lines.push(render_unset_var(shell, key)),
            }
        }
        if let Some(cmd) = render_set_var(shell, "PATH", &diff.base_path) {
            lines.push(cmd);
        }
        lines.push(render_unset_var(shell, ACTIVE_DIR_VAR));
        lines.push(render_unset_var(shell, DIFF_VAR));
    }
    lines.push(render_notice(
        shell,
        &format!(
            "cognia: project not trusted ({}). Review and run 'cognia manifest trust' (or trust it in the Projects view) to activate.",
            reason
        ),
    ));

    HookResolveOutput {
        shell: id.to_string(),
        script: lines.join("\n"),
        active_dir: None,
        activated: Vec::new(),
        trust_required: Some(prompt),
    }
}

/// Emit a shell command that prints `message` to stderr without disturbing the
/// activation eval (the rc snippet silences only the CLI process's own stderr).
fn render_notice(shell: ShellType, message: &str) -> String {
    match shell {
        ShellType::PowerShell => format!(
            "[Console]::Error.WriteLine('{}')",
            message.replace('\'', "''")
        ),
        _ => format!("printf '%s\\n' '{}' 1>&2", message.replace('\'', "'\\''")),
    }
}

/// Outcome of folding a manifest's `[env]` block into `EnvModifications`.
struct EnvApplyResult {
    /// Whether any env side effect was applied.
    applied: bool,
    /// Human-readable warnings (template/exec failures) to surface to the user
    /// as stderr notices — never fatal to the shell prompt.
    warnings: Vec<String>,
}

/// Fold a manifest's effective `[env]` block into `mods`. Order: dotenv files
/// load first, then vars in declaration order (mise semantics) — a `Set` value
/// is rendered (templates + `exec()`, allowed because the trust gate already
/// passed) and may reference an earlier var via `env.<NAME>`; an `Unset` removes
/// the variable. `_path` entries are rendered then prepended ahead of runtime
/// bin dirs so project-local tools win. A render/exec failure warns and skips
/// that entry rather than aborting activation.
async fn apply_manifest_env(
    mods: &mut EnvModifications,
    manifest: &Manifest,
    project_dir: &Path,
    cwd: &Path,
) -> EnvApplyResult {
    use crate::core::env_template::{render_env_value, EnvTemplateContext};

    // Honor the project's active profile (registry) so profile-specific `[env]`
    // overrides apply on activation, matching `manifest apply` semantics.
    let active_profile =
        crate::core::project_registry::read_active_profile(project_dir).await;
    let env = manifest.get_effective_env(&current_platform_key(), active_profile.as_deref());
    if env.is_empty() {
        return EnvApplyResult {
            applied: false,
            warnings: Vec::new(),
        };
    }

    let mut warnings: Vec<String> = Vec::new();
    // Template env = process env plus every value resolved so far (declaration
    // order), exposed to templates as `env.<NAME>`.
    let mut template_env: IndexMap<String, String> = std::env::vars().collect();

    // Dotenv files (in declared order); values feed both mods and template env.
    for file in &env.files {
        let path = resolve_project_relative(project_dir, file);
        if let Ok(content) = std::fs::read_to_string(&path) {
            for (key, value) in parse_env_file(&content) {
                template_env.insert(key.clone(), value.clone());
                mods.set_variables.insert(key, value);
            }
        }
    }

    // Vars apply in declaration order.
    for (key, value) in &env.vars {
        match value {
            EnvVar::Set(raw) => {
                let ctx = EnvTemplateContext {
                    config_root: project_dir,
                    cwd,
                    env: &template_env,
                    allow_exec: true,
                };
                match render_env_value(raw, &ctx) {
                    Ok(rendered) => {
                        template_env.insert(key.clone(), rendered.clone());
                        mods.set_variables.insert(key.clone(), rendered);
                    }
                    Err(e) => warnings.push(format!("[env] {}: {}", key, e)),
                }
            }
            EnvVar::Unset => {
                mods.set_variables.remove(key);
                template_env.shift_remove(key);
                if !mods.unset_variables.contains(key) {
                    mods.unset_variables.push(key.clone());
                }
            }
        }
    }

    // `_path` dirs: render (supports `{{config_root}}/bin`) then resolve; a
    // failing entry is skipped with a warning. Prepend ahead of runtime bins.
    if !env.path_add.is_empty() {
        let mut prepend: Vec<PathBuf> = Vec::new();
        for raw in &env.path_add {
            let ctx = EnvTemplateContext {
                config_root: project_dir,
                cwd,
                env: &template_env,
                allow_exec: true,
            };
            match render_env_value(raw, &ctx) {
                Ok(value) => prepend.push(resolve_project_relative(project_dir, &value)),
                Err(e) => warnings.push(format!("[env] _path {}: {}", raw, e)),
            }
        }
        prepend.append(&mut mods.path_prepend);
        mods.path_prepend = prepend;
    }

    EnvApplyResult {
        applied: true,
        warnings,
    }
}

/// Resolve a possibly-relative `[env]` path against the project directory.
fn resolve_project_relative(project_dir: &Path, value: &str) -> PathBuf {
    let path = Path::new(value);
    if path.is_absolute() {
        path.to_path_buf()
    } else {
        project_dir.join(path)
    }
}
