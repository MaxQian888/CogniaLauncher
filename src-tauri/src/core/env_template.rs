//! Tera/Jinja-style templating for cognia.toml `[env]` values (mise `[env]`
//! parity), rendered on shell-hook activation.
//!
//! A value may reference the project root, the current working directory, the
//! host platform, sibling env vars resolved so far, or the stdout of a shell
//! command:
//!
//! ```toml
//! [env]
//! PROJECT_ROOT = "{{ config_root }}"
//! BIN_DIR      = "{{ config_root }}/bin"
//! CACHE        = "{{ env.HOME }}/.cache/myapp"   # references the process env
//! GIT_SHA      = "{{ exec(command='git rev-parse HEAD') }}"  # runs a command
//! ```
//!
//! Security: `exec()` executes a shell command, so it is gated behind the
//! manifest trust grant. Rendering only happens for a **trusted** manifest
//! (the shell-hook trust gate runs first), and the registered `exec` stub
//! additionally hard-fails when `allow_exec` is false — defence in depth so no
//! preview/summary path can ever execute. Static classifiers ([`is_templated`],
//! [`uses_exec`]) never execute anything and feed the trust hash / review UI.

use indexmap::IndexMap;
use minijinja::value::{Kwargs, Value};
use minijinja::{context, Environment, Error, ErrorKind};
use once_cell::sync::Lazy;
use regex::Regex;
use std::path::Path;
use std::process::Command;

/// Matches an `exec(` call token — used only for static classification, never
/// to execute. Deliberately permissive (any `exec(`), erring toward flagging.
static EXEC_CALL_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"\bexec\s*\(").expect("valid exec regex"));

/// A resolved tool exposed to templates as `tools.<env_type>` (mise
/// `{{ tools.node.version }}` parity). Built after environment resolution so
/// `[env]` values can reference the runtimes activated alongside them.
#[derive(Debug, Clone, Default, serde::Serialize)]
pub struct ToolTemplateInfo {
    /// The installed version the activation resolved to (falls back to the
    /// pin spec when the provider cannot enumerate installed versions).
    pub version: String,
    /// The tool's bin directory (its first PATH prepend), when known.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bin: Option<String>,
}

/// Inputs available to a rendered `[env]` value.
pub struct EnvTemplateContext<'a> {
    /// Directory containing the active `cognia.toml`.
    pub config_root: &'a Path,
    /// Directory the shell hook is resolving from.
    pub cwd: &'a Path,
    /// Process env plus every `[env]` var resolved so far (declaration order),
    /// exposed as `env.<NAME>`.
    pub env: &'a IndexMap<String, String>,
    /// Runtimes resolved for the directory, exposed as `tools.<env_type>`
    /// (`.version` / `.bin`).
    pub tools: &'a IndexMap<String, ToolTemplateInfo>,
    /// Whether `exec()` may run (true only after the trust gate passes).
    pub allow_exec: bool,
}

/// Cheap static check: does this value contain a template expression/statement?
/// The activation fast-path skips rendering (and the trust hash skips the
/// value) when this is false.
pub fn is_templated(raw: &str) -> bool {
    raw.contains("{{") || raw.contains("{%")
}

/// Cheap static check: does this value invoke `exec(...)`? Never executes.
pub fn uses_exec(raw: &str) -> bool {
    EXEC_CALL_RE.is_match(raw)
}

/// Render one `[env]` value. Non-template strings are returned unchanged (fast
/// path). Returns a human-readable error string on a template/exec failure so
/// the caller can warn-and-skip without aborting the shell prompt.
pub fn render_env_value(raw: &str, ctx: &EnvTemplateContext) -> Result<String, String> {
    if !is_templated(raw) {
        return Ok(raw.to_string());
    }

    let mut env = Environment::new();
    let allow_exec = ctx.allow_exec;
    env.add_function(
        "exec",
        move |command: Option<String>, kwargs: Kwargs| -> Result<Value, Error> {
            // Accept both `exec('cmd')` and mise-style `exec(command='cmd')`.
            let cmd = match command {
                Some(c) => c,
                None => kwargs.get::<String>("command")?,
            };
            kwargs.assert_all_used()?;
            if !allow_exec {
                return Err(Error::new(
                    ErrorKind::InvalidOperation,
                    "exec() is not permitted for an untrusted manifest",
                ));
            }
            run_command(&cmd)
                .map(Value::from)
                .map_err(|e| Error::new(ErrorKind::InvalidOperation, e))
        },
    );

    let render_ctx = context! {
        config_root => ctx.config_root.to_string_lossy(),
        cwd => ctx.cwd.to_string_lossy(),
        os => std::env::consts::OS,
        arch => std::env::consts::ARCH,
        os_family => std::env::consts::FAMILY,
        env => Value::from_serialize(ctx.env),
        tools => Value::from_serialize(ctx.tools),
    };

    env.render_str(raw, render_ctx)
        .map_err(|e| format!("template error: {}", e))
}

/// Run a shell command and capture trimmed stdout. Uses the platform shell
/// (`cmd /C` on Windows, `sh -c` elsewhere), mirroring how the manifest hook
/// executor shells out.
fn run_command(command: &str) -> Result<String, String> {
    let output = if cfg!(windows) {
        Command::new("cmd").args(["/C", command]).output()
    } else {
        Command::new("sh").args(["-c", command]).output()
    }
    .map_err(|e| format!("failed to spawn `{}`: {}", command, e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "`{}` exited with {}: {}",
            command,
            output.status,
            stderr.trim()
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    static EMPTY_TOOLS: Lazy<IndexMap<String, ToolTemplateInfo>> = Lazy::new(IndexMap::new);

    fn ctx<'a>(root: &'a Path, env: &'a IndexMap<String, String>, allow_exec: bool) -> EnvTemplateContext<'a> {
        EnvTemplateContext {
            config_root: root,
            cwd: root,
            env,
            tools: &EMPTY_TOOLS,
            allow_exec,
        }
    }

    #[test]
    fn passthrough_non_template() {
        let root = PathBuf::from("/proj");
        let env = IndexMap::new();
        assert_eq!(
            render_env_value("plain-value", &ctx(&root, &env, false)).unwrap(),
            "plain-value"
        );
    }

    #[test]
    fn substitutes_config_root_and_platform() {
        let root = PathBuf::from("/proj");
        let env = IndexMap::new();
        let out = render_env_value("{{ config_root }}/bin", &ctx(&root, &env, false)).unwrap();
        assert!(out.ends_with("/bin"));
        assert!(out.contains("proj"));

        let os = render_env_value("{{ os }}", &ctx(&root, &env, false)).unwrap();
        assert_eq!(os, std::env::consts::OS);
    }

    #[test]
    fn references_sibling_env_var() {
        let root = PathBuf::from("/proj");
        let mut env = IndexMap::new();
        env.insert("BASE".to_string(), "/opt/base".to_string());
        let out = render_env_value("{{ env.BASE }}/lib", &ctx(&root, &env, false)).unwrap();
        assert_eq!(out, "/opt/base/lib");
    }

    #[test]
    fn exec_disabled_errors() {
        let root = PathBuf::from("/proj");
        let env = IndexMap::new();
        let err = render_env_value("{{ exec(command='echo hi') }}", &ctx(&root, &env, false))
            .unwrap_err();
        assert!(err.contains("template error"));
    }

    #[test]
    fn malformed_template_errors() {
        let root = PathBuf::from("/proj");
        let env = IndexMap::new();
        assert!(render_env_value("{{ unclosed", &ctx(&root, &env, false)).is_err());
    }

    #[test]
    fn is_templated_and_uses_exec_classifiers() {
        assert!(is_templated("{{ config_root }}"));
        assert!(is_templated("{% if x %}a{% endif %}"));
        assert!(!is_templated("plain"));
        assert!(uses_exec("{{ exec(command='ls') }}"));
        assert!(uses_exec("{{ exec ('ls') }}"));
        assert!(!uses_exec("{{ config_root }}"));
    }

    #[test]
    fn references_resolved_tools() {
        let root = PathBuf::from("/proj");
        let env = IndexMap::new();
        let mut tools = IndexMap::new();
        tools.insert(
            "node".to_string(),
            ToolTemplateInfo {
                version: "20.11.0".to_string(),
                bin: Some("/versions/node/20.11.0/bin".to_string()),
            },
        );
        let ctx = EnvTemplateContext {
            config_root: &root,
            cwd: &root,
            env: &env,
            tools: &tools,
            allow_exec: false,
        };
        assert_eq!(
            render_env_value("{{ tools.node.version }}", &ctx).unwrap(),
            "20.11.0"
        );
        assert_eq!(
            render_env_value("{{ tools.node.bin }}/node", &ctx).unwrap(),
            "/versions/node/20.11.0/bin/node"
        );
        // An unknown tool renders like any undefined template value (empty
        // under minijinja's lenient default, matching `env.<MISSING>`).
        let missing = render_env_value("{{ tools.python.version }}", &ctx);
        assert!(matches!(missing.as_deref(), Ok("")) || missing.is_err());
    }

    #[test]
    fn exec_enabled_runs_command() {
        let root = PathBuf::from("/proj");
        let env = IndexMap::new();
        // Portable echo across cmd.exe and sh.
        let out = render_env_value("{{ exec(command='echo hello') }}", &ctx(&root, &env, true))
            .unwrap();
        assert_eq!(out.trim(), "hello");
    }
}
