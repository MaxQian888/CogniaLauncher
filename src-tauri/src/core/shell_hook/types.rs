use serde::{Deserialize, Serialize};

/// Marker fence delimiting the Cognia hook block inside a shell rc file.
pub const HOOK_MARKER_BEGIN: &str = "# >>> cognia shell hook >>>";
pub const HOOK_MARKER_END: &str = "# <<< cognia shell hook <<<";

/// Shell env var holding the project directory currently activated by the hook.
pub const ACTIVE_DIR_VAR: &str = "COGNIA_ACTIVE_DIR";
/// Shell env var holding the base64(JSON) restore record for the active dir.
pub const DIFF_VAR: &str = "__COGNIA_DIFF";

/// A generated hook snippet for a single shell, ready to paste into an rc file.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HookSnippet {
    pub shell: String,
    pub snippet: String,
    pub marker_begin: String,
    pub marker_end: String,
}

/// Install status of the hook for a single shell.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HookInstallStatus {
    pub shell: String,
    pub config_path: Option<String>,
    pub installed: bool,
    /// Whether automatic prompt/cd activation is supported for this shell.
    pub supported: bool,
    pub note: Option<String>,
}

/// A project's manifest declares a security surface (hooks and/or an `[env]`
/// block) that has not been trusted at its current content. Auto-activation
/// performed NO environment changes; the user must review and grant trust.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectTrustPrompt {
    /// Canonicalized cognia.toml path (the trust registry key).
    pub manifest_path: String,
    /// Unified security hash to pass to the trust-grant command.
    pub security_hash: String,
    /// "needs_confirm" (never trusted) or "changed" (edited since the grant).
    pub reason: String,
    /// Hook commands the manifest would run on apply.
    pub commands: Vec<String>,
    /// Variable names the `[env]` block would inject (values omitted).
    pub env_keys: Vec<String>,
    /// Variable names the `[env]` block would explicitly unset (`KEY = false`).
    pub unset_keys: Vec<String>,
    /// Variable names whose value is a template evaluated on activation.
    pub templated_keys: Vec<String>,
    /// Variable names (or `_path` entries) that run a shell command via
    /// `exec(...)` on activation — the highest-risk items to review.
    pub exec_keys: Vec<String>,
    /// Dotenv files the `[env]` block would load.
    pub dotenv_files: Vec<String>,
    /// Directories the `[env]` block would prepend to PATH.
    pub path_additions: Vec<String>,
    /// `[env]._venv` declarations (human-readable): venv creation shells out
    /// and activation mutates PATH, so it is part of the reviewed surface.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub venvs: Vec<String>,
    /// `[tasks]` command lines (`name: cmd`) — tasks run arbitrary commands.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tasks: Vec<String>,
}

/// One activation/shell-integration diagnostic check.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DoctorCheck {
    /// Stable identifier (e.g. `hook-installed`, `shim-path`, `shim-hook-conflict`).
    pub id: String,
    /// `ok` | `warn` | `error`.
    pub level: String,
    pub title: String,
    pub detail: String,
}

/// Aggregated activation diagnostics ("doctor"): hook install state, shim/PATH
/// integration, shim-vs-hook conflicts, and untrusted tracked projects.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct ShellIntegrationReport {
    pub checks: Vec<DoctorCheck>,
    /// Worst level across all checks: `ok` | `warn` | `error`.
    pub overall: String,
}

/// Output of resolving the environment for a directory: an eval-able script the
/// shell hook consumes, plus a human-facing summary of what was activated.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HookResolveOutput {
    pub shell: String,
    pub script: String,
    pub active_dir: Option<String>,
    /// `env_type@version` labels for each environment activated.
    pub activated: Vec<String>,
    /// Set when the directory's cognia.toml is untrusted/changed — activation
    /// was skipped and the GUI should surface a trust prompt.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub trust_required: Option<ProjectTrustPrompt>,
}
