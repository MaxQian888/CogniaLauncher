use super::types::*;
use crate::config::manifest::{EnvConfig, EnvVar, ManifestChain, ManifestLayer};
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
    /// TRUSTED manifest layer files active in this activation. Drives per-
    /// layer enter/leave hooks: a layer entering this set fires its `enter`
    /// hooks, a layer leaving it fires its `leave` hooks — so moving between
    /// subdirectories of the same project fires nothing (mise model).
    #[serde(default)]
    layers: Vec<String>,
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
        // Each snippet first establishes COGNIA_SESSION_ID (one id per shell
        // instance, inherited by subshells) so session pins can be isolated
        // per terminal.
        ShellType::Bash => format!(
            "export COGNIA_SESSION_ID=\"${{COGNIA_SESSION_ID:-cognia-$$-$RANDOM$RANDOM}}\"\n__cognia_hook() {{\n  eval \"$(\"{exe}\" hook resolve --shell {id} --cwd \"$PWD\" 2>/dev/null)\"\n}}\ncase \";${{PROMPT_COMMAND:-}};\" in\n  *\";__cognia_hook;\"*) ;;\n  *) PROMPT_COMMAND=\"__cognia_hook;${{PROMPT_COMMAND:-}}\" ;;\nesac",
            exe = exe,
            id = id
        ),
        ShellType::Zsh => format!(
            "export COGNIA_SESSION_ID=\"${{COGNIA_SESSION_ID:-cognia-$$-$RANDOM$RANDOM}}\"\n__cognia_hook() {{\n  eval \"$(\"{exe}\" hook resolve --shell {id} --cwd \"$PWD\" 2>/dev/null)\"\n}}\ntypeset -ag precmd_functions\nif [[ -z ${{precmd_functions[(r)__cognia_hook]}} ]]; then\n  precmd_functions+=(__cognia_hook)\nfi",
            exe = exe,
            id = id
        ),
        ShellType::Fish => format!(
            "if not set -q COGNIA_SESSION_ID\n    set -gx COGNIA_SESSION_ID \"cognia-$fish_pid-\"(random)(random)\nend\nfunction __cognia_hook --on-variable PWD\n    \"{exe}\" hook resolve --shell {id} --cwd \"$PWD\" 2>/dev/null | source\nend\n__cognia_hook",
            exe = exe,
            id = id
        ),
        ShellType::PowerShell => format!(
            "if (-not $env:COGNIA_SESSION_ID) {{ $env:COGNIA_SESSION_ID = \"cognia-$PID-$(Get-Random)\" }}\nfunction global:__cognia_hook {{\n  $script = & \"{exe}\" hook resolve --shell {id} --cwd $PWD.Path 2>$null\n  if ($script) {{ Invoke-Expression $script }}\n}}\nif (-not (Test-Path Function:\\__cognia_prompt_orig)) {{\n  Copy-Item Function:\\prompt Function:\\__cognia_prompt_orig\n}}\nfunction global:prompt {{\n  __cognia_hook\n  __cognia_prompt_orig\n}}",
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
/// for the directory simultaneously, folds in every *trusted* manifest layer's
/// `[env]` block (the full `cognia.toml` / `cognia.local.toml` ancestor chain,
/// mise config-hierarchy model), and emits a single eval-able script.
///
/// Trust is evaluated PER LAYER: a layer whose security surface is untrusted
/// (or edited since its grant) contributes NO `[env]` side effects — the
/// output carries a `trust_required` prompt for the nearest such layer and a
/// stderr notice per skipped layer. Version pins ([`environments`] tables and
/// plain version files like `.nvmrc`) are not a code-execution vector and
/// activate regardless, so one untrusted ancestor cannot brick every project
/// below it.
pub async fn resolve_hook_output(
    shell: ShellType,
    cwd: &Path,
    manager: &EnvironmentManager,
) -> HookResolveOutput {
    let id = shell.id().to_string();
    let cwd_str = cwd.to_string_lossy().to_string();

    let active_dir = std::env::var(ACTIVE_DIR_VAR).ok().filter(|s| !s.is_empty());
    let prior_diff = std::env::var(DIFF_VAR).ok().and_then(|t| decode_diff(&t));

    // Discover the manifest ancestor chain and split it by trust. Only
    // manifest layers can inject arbitrary `[env]` vars or run hooks, so they
    // are the sole sources requiring a trust grant; layers without security
    // content pass through freely.
    let chain = ManifestChain::discover(cwd).await;
    let mut trusted_layers: Vec<&ManifestLayer> = Vec::new();
    let mut untrusted_layers: Vec<(&ManifestLayer, TrustStatus)> = Vec::new();
    if !chain.is_empty() {
        let needs_registry = chain
            .layers
            .iter()
            .any(|layer| manifest_has_security_content(&layer.manifest));
        let registry = if needs_registry {
            TrustRegistry::load().await.unwrap_or_default()
        } else {
            TrustRegistry::default()
        };
        for layer in &chain.layers {
            if !manifest_has_security_content(&layer.manifest) {
                trusted_layers.push(layer);
                continue;
            }
            let canonical = canonical_manifest_path(&layer.path);
            match registry.evaluate(&canonical, &layer.manifest, false) {
                TrustStatus::Trusted => trusted_layers.push(layer),
                status => untrusted_layers.push((layer, status)),
            }
        }
    }

    // Surface the nearest untrusted layer as the actionable trust prompt.
    let trust_prompt = untrusted_layers
        .last()
        .map(|(layer, status)| build_trust_prompt(layer, *status));

    // Fast path: the directory is already active. Skip re-activation UNLESS a
    // pin file changed on disk since activation (direnv mtime reload), so an
    // edit to `.nvmrc`/`cognia.toml`/etc. in the active dir takes effect on the
    // next prompt without a `cd` out/in. (Every chain layer's mtime is tracked
    // as a pin, so editing any `[env]`/`[hooks]` re-runs the trust gate.)
    // While a trust prompt is pending the fast path is skipped so the notice
    // re-surfaces each prompt (direnv model) and a GUI grant/revoke takes
    // effect without an mtime change.
    if active_dir.as_deref() == Some(cwd_str.as_str()) && untrusted_layers.is_empty() {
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

    // Session pins (this terminal's overlaid on the shared global session)
    // override project detection, so `cognia env use --session` governs the
    // hooked shell too. The pin store file is mtime-tracked below, so a pin
    // change re-triggers activation on the next prompt.
    let session_store = crate::core::session_pin::SessionPinStore::load().await;
    let session_id = crate::core::session_pin::current_session_id();
    let overrides: Vec<crate::core::DetectedEnvironment> = session_store
        .overlay_for(session_id.as_deref())
        .values()
        .map(crate::core::session_pin::session_detected)
        .collect();
    let activation = manager
        .get_dir_activation_with_overrides(cwd, &overrides)
        .await
        .unwrap_or_else(|_| crate::core::environment::DirActivation::default());
    let (mut mods, detected, tools) = (activation.mods, activation.detected, activation.tools);

    // Fold every trusted layer's `[env]` block (static vars + dotenv files +
    // PATH additions) into the modifications, outermost layer first so nearer
    // layers override (mise hierarchy semantics). Each block resolves paths
    // and `{{config_root}}` against its own layer directory.
    let mut env_applied = false;
    let mut env_warnings: Vec<String> = Vec::new();
    if !trusted_layers.is_empty() {
        // The active profile belongs to the project root (nearest cognia.toml)
        // and applies uniformly to every layer's overlays, matching
        // `manifest apply` semantics.
        let active_profile = match chain.config_root() {
            Some(root) => crate::core::project_registry::read_active_profile(root).await,
            None => None,
        };
        let platform = current_platform_key();
        let env_layers: Vec<(&ManifestLayer, EnvConfig)> = trusted_layers
            .iter()
            .filter_map(|layer| {
                let env = layer
                    .manifest
                    .get_effective_env(&platform, active_profile.as_deref());
                if env.is_empty() {
                    None
                } else {
                    Some((*layer, env))
                }
            })
            .collect();
        let result = apply_chain_env(&mut mods, &env_layers, cwd, &tools).await;
        env_applied = result.applied;
        env_warnings = result.warnings;
    }

    let mut lines: Vec<String> = Vec::new();
    // Surface any `[env]` template/exec failures as non-fatal stderr notices.
    for warning in &env_warnings {
        lines.push(render_notice(shell, &format!("cognia: {}", warning)));
    }
    // A broken ancestor manifest is a warning, never a hard failure.
    for (path, error) in &chain.errors {
        lines.push(render_notice(
            shell,
            &format!("cognia: failed to parse {}: {}", path.display(), error),
        ));
    }
    // Untrusted layers are skipped, not activated — say so on every prompt
    // until the user grants or revokes (direnv model).
    for (layer, status) in &untrusted_layers {
        let reason = match status {
            TrustStatus::Changed => "changed",
            _ => "needs_confirm",
        };
        lines.push(render_notice(
            shell,
            &format!(
                "cognia: {} not trusted ({}). Review and run 'cognia manifest trust' (or trust it in the Projects view) to activate its [env].",
                layer.path.display(),
                reason
            ),
        ));
    }

    // Per-layer `leave` hooks (mise model): a trusted layer that was active
    // but is no longer part of the (trusted) chain fires its leave hooks —
    // executed by the cognia process, child-first; failures warn, never
    // break the prompt. Moving between subdirectories of the same project
    // keeps the layer set identical, so nothing fires.
    let trusted_layer_paths: Vec<String> = trusted_layers
        .iter()
        .map(|layer| layer.path.to_string_lossy().to_string())
        .collect();
    if let Some(diff) = &prior_diff {
        let departed: Vec<&String> = diff
            .layers
            .iter()
            .rev()
            .filter(|path| !trusted_layer_paths.contains(path))
            .collect();
        for path in departed {
            for warning in run_departed_leave_hooks(Path::new(path)).await {
                lines.push(render_notice(shell, &warning));
            }
        }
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
            trust_required: trust_prompt,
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
    //    a later in-place edit re-triggers activation. Every chain layer file
    //    (trusted, untrusted, or unparsable) is tracked so editing any
    //    `[env]`/`[hooks]` — or fixing a broken file — re-runs the trust gate.
    let mut pins: Vec<(String, u64)> = detected
        .iter()
        .filter_map(|d| {
            d.source_path
                .as_ref()
                .map(|p| (p.to_string_lossy().to_string(), file_mtime_secs(p)))
        })
        .collect();
    let session_store_pin =
        crate::core::session_pin::SessionPinStore::state_file_path().into_iter();
    let layer_pins = chain
        .layer_paths()
        .into_iter()
        .chain(chain.errors.iter().map(|(path, _)| path.clone()))
        .chain(session_store_pin);
    for path in layer_pins {
        let key = path.to_string_lossy().to_string();
        if !pins.iter().any(|(existing, _)| *existing == key) {
            pins.push((key, file_mtime_secs(&path)));
        }
    }
    // Per-layer `enter` hooks: trusted layers newly joining the active set,
    // parent-first, with the freshly activated PATH/vars in their process env.
    let entered: Vec<&&ManifestLayer> = trusted_layers
        .iter()
        .filter(|layer| {
            let key = layer.path.to_string_lossy().to_string();
            let already_active = prior_diff
                .as_ref()
                .map(|diff| diff.layers.contains(&key))
                .unwrap_or(false);
            !already_active && !layer.manifest.hooks.enter.is_empty()
        })
        .collect();
    if !entered.is_empty() {
        let mut hook_extra_env: HashMap<String, String> = mods
            .set_variables
            .iter()
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect();
        hook_extra_env.insert("PATH".to_string(), new_path.clone());
        let platform = current_platform_key();
        let redactor = chain_redactor(&chain, &mods);
        for layer in entered {
            let report = crate::core::manifest_hooks::run_hooks(
                &layer.manifest.hooks.enter,
                &crate::core::manifest_hooks::HookContext {
                    manifest_path: &layer.path,
                    installed_specs: &[],
                    platform: &platform,
                    extra_env: &hook_extra_env,
                    redactor: &redactor,
                },
            )
            .await;
            if let Some(failure) = report.failure_summary() {
                lines.push(render_notice(
                    shell,
                    &format!("cognia: enter hook ({}): {}", layer.path.display(), failure),
                ));
            }
        }
    }

    let new_diff = ActivationDiff {
        dir: cwd_str.clone(),
        base_path: clean_path,
        vars: new_vars,
        pins,
        layers: trusted_layer_paths,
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
        trust_required: trust_prompt,
    }
}

/// Build the activation-path redactor: the chain's union `redactions` globs
/// seeded with the RESOLVED activation values (covers templated vars and
/// dotenv-loaded secrets alike).
fn chain_redactor(
    chain: &ManifestChain,
    mods: &EnvModifications,
) -> crate::core::redaction::Redactor {
    let mut patterns: Vec<String> = Vec::new();
    for layer in &chain.layers {
        for pattern in &layer.manifest.redactions {
            if !patterns.contains(pattern) {
                patterns.push(pattern.clone());
            }
        }
    }
    crate::core::redaction::Redactor::new(
        &patterns,
        mods.set_variables
            .iter()
            .map(|(k, v)| (k.as_str(), v.as_str())),
    )
}

/// Run a departed layer's `leave` hooks. The layer file is re-loaded and its
/// trust re-evaluated (it may have been edited or revoked since activation);
/// the hook process inherits the still-exported prior activation env from the
/// shell. Returns warning notices; failures never break the prompt.
async fn run_departed_leave_hooks(layer_path: &Path) -> Vec<String> {
    let mut warnings = Vec::new();
    let Ok(manifest) = crate::config::manifest::Manifest::load(layer_path).await else {
        return warnings;
    };
    if manifest.hooks.leave.is_empty() {
        return warnings;
    }
    if manifest_has_security_content(&manifest) {
        let registry = TrustRegistry::load().await.unwrap_or_default();
        let canonical = canonical_manifest_path(layer_path);
        if registry.evaluate(&canonical, &manifest, false) != TrustStatus::Trusted {
            return warnings;
        }
    }
    let platform = current_platform_key();
    let raw_pairs: Vec<(String, String)> = manifest
        .env
        .vars
        .iter()
        .filter_map(|(key, value)| value.as_str().map(|v| (key.clone(), v.to_string())))
        .collect();
    let redactor = crate::core::redaction::Redactor::new(
        &manifest.redactions,
        raw_pairs.iter().map(|(k, v)| (k.as_str(), v.as_str())),
    );
    let report = crate::core::manifest_hooks::run_hooks(
        &manifest.hooks.leave,
        &crate::core::manifest_hooks::HookContext {
            manifest_path: layer_path,
            installed_specs: &[],
            platform: &platform,
            extra_env: &HashMap::new(),
            redactor: &redactor,
        },
    )
    .await;
    if let Some(failure) = report.failure_summary() {
        warnings.push(format!(
            "cognia: leave hook ({}): {}",
            layer_path.display(),
            failure
        ));
    }
    warnings
}

/// Build the trust prompt payload for an untrusted chain layer.
fn build_trust_prompt(layer: &ManifestLayer, status: TrustStatus) -> ProjectTrustPrompt {
    let summary = manifest_security_summary(&layer.manifest);
    let reason = match status {
        TrustStatus::Changed => "changed",
        _ => "needs_confirm",
    }
    .to_string();
    ProjectTrustPrompt {
        manifest_path: canonical_manifest_path(&layer.path),
        security_hash: manifest_security_hash(&layer.manifest),
        reason,
        commands: summary.commands,
        env_keys: summary.env_keys,
        unset_keys: summary.unset_keys,
        templated_keys: summary.templated_keys,
        exec_keys: summary.exec_keys,
        dotenv_files: summary.dotenv_files,
        path_additions: summary.path_additions,
        venvs: summary.venvs,
        tasks: summary.tasks,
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

/// The concrete activation environment for a directory, shared with the task
/// runner (tasks run inside the same env a hooked shell would see): merged
/// runtime modifications + every trusted layer's `[env]`/venv, the resolved
/// tools, and the chain-union redactor.
pub(crate) struct DirEnvironment {
    pub mods: EnvModifications,
    pub tools: IndexMap<String, crate::core::env_template::ToolTemplateInfo>,
    pub redactor: crate::core::redaction::Redactor,
    pub warnings: Vec<String>,
}

/// Build [`DirEnvironment`] for `cwd`: chain discovery, per-layer trust
/// split (untrusted layers contribute nothing), session-pin overrides, and
/// the trusted layers' `[env]` blocks — the non-shell-emitting core of
/// [`resolve_hook_output`].
pub(crate) async fn build_dir_environment(
    cwd: &Path,
    manager: &EnvironmentManager,
    extra_overrides: &[crate::core::DetectedEnvironment],
) -> DirEnvironment {
    let chain = ManifestChain::discover(cwd).await;
    let mut trusted_layers: Vec<&ManifestLayer> = Vec::new();
    if !chain.is_empty() {
        let needs_registry = chain
            .layers
            .iter()
            .any(|layer| manifest_has_security_content(&layer.manifest));
        let registry = if needs_registry {
            TrustRegistry::load().await.unwrap_or_default()
        } else {
            TrustRegistry::default()
        };
        for layer in &chain.layers {
            if !manifest_has_security_content(&layer.manifest)
                || registry.evaluate(
                    &canonical_manifest_path(&layer.path),
                    &layer.manifest,
                    false,
                ) == TrustStatus::Trusted
            {
                trusted_layers.push(layer);
            }
        }
    }

    let session_store = crate::core::session_pin::SessionPinStore::load().await;
    let session_id = crate::core::session_pin::current_session_id();
    let mut overrides: Vec<crate::core::DetectedEnvironment> = session_store
        .overlay_for(session_id.as_deref())
        .values()
        .map(crate::core::session_pin::session_detected)
        .collect();
    // Explicit caller overrides (`cognia exec node@22 -- …`) beat session pins.
    for extra in extra_overrides {
        match overrides
            .iter_mut()
            .find(|existing| existing.env_type == extra.env_type)
        {
            Some(existing) => *existing = extra.clone(),
            None => overrides.push(extra.clone()),
        }
    }
    let activation = manager
        .get_dir_activation_with_overrides(cwd, &overrides)
        .await
        .unwrap_or_else(|_| crate::core::environment::DirActivation::default());
    let (mut mods, tools) = (activation.mods, activation.tools);

    let mut warnings: Vec<String> = Vec::new();
    if !trusted_layers.is_empty() {
        let active_profile = match chain.config_root() {
            Some(root) => crate::core::project_registry::read_active_profile(root).await,
            None => None,
        };
        let platform = current_platform_key();
        let env_layers: Vec<(&ManifestLayer, EnvConfig)> = trusted_layers
            .iter()
            .filter_map(|layer| {
                let env = layer
                    .manifest
                    .get_effective_env(&platform, active_profile.as_deref());
                if env.is_empty() {
                    None
                } else {
                    Some((*layer, env))
                }
            })
            .collect();
        let result = apply_chain_env(&mut mods, &env_layers, cwd, &tools).await;
        warnings.extend(result.warnings);
    }

    let redactor = chain_redactor(&chain, &mods);
    DirEnvironment {
        mods,
        tools,
        redactor,
        warnings,
    }
}

/// Outcome of folding the chain's `[env]` blocks into `EnvModifications`.
struct EnvApplyResult {
    /// Whether any env side effect was applied.
    applied: bool,
    /// Human-readable warnings (template/exec failures) to surface to the user
    /// as stderr notices — never fatal to the shell prompt.
    warnings: Vec<String>,
}

/// Fold every trusted layer's effective `[env]` block into `mods`, outermost
/// layer first (mise hierarchy semantics: a nearer layer's same-key var wins,
/// and its templates may reference variables set by outer layers). Within a
/// layer: dotenv files load first, then vars in declaration order — a `Set`
/// value is rendered (templates + `exec()`, allowed because the trust gate
/// already passed) and may reference an earlier var via `env.<NAME>`; an
/// `Unset` removes the variable. Every path-like entry (`_files`, `_path`,
/// `{{config_root}}`) resolves against ITS OWN layer's directory. `_path`
/// entries are prepended ahead of runtime bin dirs, nearest layer foremost. A
/// render/exec failure warns and skips that entry rather than aborting
/// activation.
async fn apply_chain_env(
    mods: &mut EnvModifications,
    env_layers: &[(&ManifestLayer, EnvConfig)],
    cwd: &Path,
    tools: &IndexMap<String, crate::core::env_template::ToolTemplateInfo>,
) -> EnvApplyResult {
    use crate::core::env_template::{render_env_value, EnvTemplateContext};

    if env_layers.is_empty() {
        return EnvApplyResult {
            applied: false,
            warnings: Vec::new(),
        };
    }

    let mut warnings: Vec<String> = Vec::new();
    // Template env = process env plus every value resolved so far (across
    // layers, in declaration order), exposed to templates as `env.<NAME>`.
    let mut template_env: IndexMap<String, String> = std::env::vars().collect();

    for (layer, env) in env_layers {
        let layer_dir = layer.dir.as_path();

        // Dotenv files (in declared order); values feed both mods and
        // template env.
        for file in &env.files {
            let path = resolve_project_relative(layer_dir, file);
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
                        config_root: layer_dir,
                        cwd,
                        env: &template_env,
                        tools,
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

        // `_path` dirs: render (supports `{{config_root}}/bin`) then resolve;
        // a failing entry is skipped with a warning. Prepending per layer in
        // outer→near order leaves the NEAREST layer's dirs foremost.
        if !env.path_add.is_empty() {
            let mut prepend: Vec<PathBuf> = Vec::new();
            for raw in &env.path_add {
                let ctx = EnvTemplateContext {
                    config_root: layer_dir,
                    cwd,
                    env: &template_env,
                    tools,
                    allow_exec: true,
                };
                match render_env_value(raw, &ctx) {
                    Ok(value) => prepend.push(resolve_project_relative(layer_dir, &value)),
                    Err(e) => warnings.push(format!("[env] _path {}: {}", raw, e)),
                }
            }
            prepend.append(&mut mods.path_prepend);
            mods.path_prepend = prepend;
        }

        // `_venv`: activate (and optionally create) the layer's Python venv.
        // The venv bin dir goes FOREMOST so its interpreter wins over the
        // runtime bins; VIRTUAL_ENV is exported for tooling that checks it.
        if let Some(venv) = &env.venv {
            match ensure_venv(venv, layer_dir, tools).await {
                Ok(venv_dir) => {
                    let venv_str = venv_dir.to_string_lossy().to_string();
                    template_env.insert("VIRTUAL_ENV".to_string(), venv_str.clone());
                    mods.set_variables
                        .insert("VIRTUAL_ENV".to_string(), venv_str);
                    mods.path_prepend.insert(0, venv_bin_dir(&venv_dir));
                }
                Err(e) => warnings.push(format!("[env] _venv: {}", e)),
            }
        }
    }

    EnvApplyResult {
        applied: true,
        warnings,
    }
}

/// The platform-specific executables directory inside a venv.
fn venv_bin_dir(venv_dir: &Path) -> PathBuf {
    if cfg!(windows) {
        venv_dir.join("Scripts")
    } else {
        venv_dir.join("bin")
    }
}

/// Resolve (and, with `create = true`, create) the declared venv. Creation
/// prefers `uv venv` when uv is installed (mise model), falling back to
/// `python -m venv` with the directory's resolved python runtime when one is
/// active, else the PATH python.
async fn ensure_venv(
    venv: &crate::config::manifest::VenvConfig,
    layer_dir: &Path,
    tools: &IndexMap<String, crate::core::env_template::ToolTemplateInfo>,
) -> Result<PathBuf, String> {
    let venv_dir = resolve_project_relative(layer_dir, &venv.path);
    // `pyvenv.cfg` is the canonical marker of an initialized venv.
    if venv_dir.join("pyvenv.cfg").exists() {
        return Ok(venv_dir);
    }
    if !venv.create {
        return Err(format!(
            "venv {} does not exist (set `create = true` in [env]._venv to auto-create)",
            venv_dir.display()
        ));
    }

    if which::which("uv").is_ok() {
        let mut cmd = tokio::process::Command::new("uv");
        cmd.arg("venv").arg(&venv_dir);
        if let Some(python) = &venv.python {
            cmd.args(["--python", python]);
        }
        cmd.args(&venv.uv_args);
        cmd.current_dir(layer_dir);
        run_venv_creation(cmd, "uv venv").await?;
        return Ok(venv_dir);
    }

    // No uv: use the directory's resolved python runtime when available so
    // the venv matches the pinned version, else whatever python is on PATH.
    let python_exe = tools
        .get("python")
        .and_then(|tool| tool.bin.as_deref())
        .map(|bin| {
            Path::new(bin).join(if cfg!(windows) { "python.exe" } else { "python" })
        })
        .filter(|candidate| candidate.exists())
        .map(|candidate| candidate.to_string_lossy().to_string())
        .unwrap_or_else(|| "python".to_string());
    let mut cmd = tokio::process::Command::new(python_exe);
    cmd.args(["-m", "venv"]);
    cmd.args(&venv.python_args);
    cmd.arg(&venv_dir);
    cmd.current_dir(layer_dir);
    run_venv_creation(cmd, "python -m venv").await?;
    Ok(venv_dir)
}

/// Run a venv-creation command, mapping spawn/exit failures to a warning line.
async fn run_venv_creation(
    mut cmd: tokio::process::Command,
    label: &str,
) -> Result<(), String> {
    let output = cmd
        .output()
        .await
        .map_err(|e| format!("failed to spawn {}: {}", label, e))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "{} exited with {}: {}",
            label,
            output.status,
            stderr.trim()
        ));
    }
    Ok(())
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
