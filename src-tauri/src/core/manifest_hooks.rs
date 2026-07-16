//! Manifest hook executor.
//!
//! Runs `[hooks]` commands (and custom-package `post_install` commands)
//! through the platform shell, with:
//!
//! - per-hook platform filtering (`platforms = ["windows", "linux"]`)
//! - abort-by-default failure semantics: a failing hook stops the remaining
//!   hooks and fails the surrounding apply/update; `on_failure = "warn"`
//!   downgrades the failure to a logged warning (devbox `set -e` model,
//!   stricter than mise's warn-and-continue)
//! - context env vars: `COGNIA_MANIFEST_PATH` and
//!   `COGNIA_INSTALLED_PACKAGES` (JSON array of `provider:name@version`)
//! - a `COGNIA_NO_HOOKS=1` recursion guard, set in the child environment and
//!   honored on entry so a hook invoking `cognia` again can never re-trigger
//!   hook execution
//!
//! Trust is enforced by the caller (`ManifestEngine`) via
//! [`crate::core::manifest_trust`] BEFORE this module runs anything.

use crate::config::manifest::HookCommand;
use crate::platform::process::{execute_shell, ProcessOptions};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;

/// Recursion guard env var (mise: `MISE_NO_HOOKS`).
pub const NO_HOOKS_ENV: &str = "COGNIA_NO_HOOKS";
/// Manifest path exposed to hook processes.
pub const MANIFEST_PATH_ENV: &str = "COGNIA_MANIFEST_PATH";
/// JSON array of `provider:name@version` specs exposed to hook processes.
pub const INSTALLED_PACKAGES_ENV: &str = "COGNIA_INSTALLED_PACKAGES";

/// Hard ceiling so a hung hook cannot wedge an apply forever.
const HOOK_TIMEOUT: Duration = Duration::from_secs(10 * 60);

/// Execution context shared by every hook in one run.
pub struct HookContext<'a> {
    pub manifest_path: &'a Path,
    /// `provider:name@version` specs of packages realized by this run.
    pub installed_specs: &'a [String],
    /// Platform key matching manifest platform filters (e.g. "windows").
    pub platform: &'a str,
    /// Extra environment for the hook process (e.g. the activated PATH and
    /// `[env]` vars for enter hooks). Context/guard vars always win over it.
    pub extra_env: &'a HashMap<String, String>,
    /// Masks manifest-declared secret values in the captured stdout/stderr
    /// BEFORE they reach reports, notices or logs (see `core::redaction`).
    pub redactor: &'a crate::core::redaction::Redactor,
}

/// Outcome of one hook command.
#[derive(Debug, Clone, Serialize)]
pub struct HookOutcome {
    pub command: String,
    pub success: bool,
    /// Skipped by platform filter or the recursion guard.
    pub skipped: bool,
    /// Failure downgraded to a warning via `on_failure = "warn"`.
    pub downgraded: bool,
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
}

/// Result of running a hook list: the per-hook outcomes plus whether the
/// surrounding operation must abort.
#[derive(Debug, Clone, Serialize, Default)]
pub struct HookRunReport {
    pub outcomes: Vec<HookOutcome>,
    /// Set when a non-downgraded hook failed; remaining hooks were not run.
    pub aborted: bool,
}

impl HookRunReport {
    pub fn failure_summary(&self) -> Option<String> {
        self.outcomes
            .iter()
            .find(|outcome| !outcome.success && !outcome.skipped && !outcome.downgraded)
            .map(|outcome| {
                let detail = if outcome.stderr.trim().is_empty() {
                    outcome.stdout.trim().to_string()
                } else {
                    outcome.stderr.trim().to_string()
                };
                if detail.is_empty() {
                    format!(
                        "hook failed (exit {}): {}",
                        outcome.exit_code.unwrap_or(-1),
                        outcome.command
                    )
                } else {
                    format!(
                        "hook failed (exit {}): {} — {}",
                        outcome.exit_code.unwrap_or(-1),
                        outcome.command,
                        detail
                    )
                }
            })
    }
}

fn hook_matches_platform(hook: &HookCommand, platform: &str) -> bool {
    hook.platforms.is_empty() || hook.platforms.iter().any(|p| p == platform)
}

fn hook_env(ctx: &HookContext<'_>) -> HashMap<String, String> {
    let mut env = ctx.extra_env.clone();
    env.insert(NO_HOOKS_ENV.to_string(), "1".to_string());
    env.insert(
        MANIFEST_PATH_ENV.to_string(),
        ctx.manifest_path.to_string_lossy().to_string(),
    );
    env.insert(
        INSTALLED_PACKAGES_ENV.to_string(),
        serde_json::to_string(ctx.installed_specs).unwrap_or_else(|_| "[]".to_string()),
    );
    env
}

/// Run a hook list in declared order. Stops at the first non-downgraded
/// failure (`aborted = true`); platform-filtered hooks are recorded as
/// skipped, never silently dropped.
pub async fn run_hooks(hooks: &[HookCommand], ctx: &HookContext<'_>) -> HookRunReport {
    let mut report = HookRunReport::default();

    // Recursion guard: a `cognia` process spawned BY a hook must not run
    // hooks again.
    if std::env::var(NO_HOOKS_ENV).map(|v| v == "1").unwrap_or(false) {
        log::warn!(
            "{}=1 set — skipping {} manifest hook(s) (recursion guard)",
            NO_HOOKS_ENV,
            hooks.len()
        );
        report.outcomes = hooks
            .iter()
            .map(|hook| HookOutcome {
                command: hook.run.clone(),
                success: true,
                skipped: true,
                downgraded: false,
                exit_code: None,
                stdout: String::new(),
                stderr: String::new(),
            })
            .collect();
        return report;
    }

    let cwd = ctx
        .manifest_path
        .parent()
        .map(|parent| parent.to_string_lossy().to_string());
    let env = hook_env(ctx);

    for hook in hooks {
        if !hook_matches_platform(hook, ctx.platform) {
            report.outcomes.push(HookOutcome {
                command: hook.run.clone(),
                success: true,
                skipped: true,
                downgraded: false,
                exit_code: None,
                stdout: String::new(),
                stderr: String::new(),
            });
            continue;
        }

        let options = ProcessOptions {
            cwd: cwd.clone(),
            env: env.clone(),
            timeout: Some(HOOK_TIMEOUT),
            capture_output: true,
        };

        let downgrade = hook
            .on_failure
            .as_deref()
            .map(|v| v.eq_ignore_ascii_case("warn"))
            .unwrap_or(false);

        match execute_shell(&hook.run, Some(options)).await {
            Ok(output) if output.success => {
                report.outcomes.push(HookOutcome {
                    command: hook.run.clone(),
                    success: true,
                    skipped: false,
                    downgraded: false,
                    exit_code: Some(output.exit_code),
                    stdout: ctx.redactor.mask(&output.stdout),
                    stderr: ctx.redactor.mask(&output.stderr),
                });
            }
            Ok(output) => {
                log::warn!(
                    "manifest hook failed (exit {}): {}",
                    output.exit_code,
                    hook.run
                );
                report.outcomes.push(HookOutcome {
                    command: hook.run.clone(),
                    success: false,
                    skipped: false,
                    downgraded: downgrade,
                    exit_code: Some(output.exit_code),
                    stdout: ctx.redactor.mask(&output.stdout),
                    stderr: ctx.redactor.mask(&output.stderr),
                });
                if !downgrade {
                    report.aborted = true;
                    break;
                }
            }
            Err(err) => {
                log::warn!("manifest hook could not run: {} — {}", hook.run, err);
                report.outcomes.push(HookOutcome {
                    command: hook.run.clone(),
                    success: false,
                    skipped: false,
                    downgraded: downgrade,
                    exit_code: None,
                    stdout: String::new(),
                    stderr: err.to_string(),
                });
                if !downgrade {
                    report.aborted = true;
                    break;
                }
            }
        }
    }

    report
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `run_hooks` reads the process-wide `COGNIA_NO_HOOKS` env var and the
    /// recursion-guard test mutates it — every test in this module must hold
    /// this lock so they never observe each other's env state.
    static ENV_LOCK: once_cell::sync::Lazy<std::sync::Mutex<()>> =
        once_cell::sync::Lazy::new(|| std::sync::Mutex::new(()));

    fn hook(run: &str) -> HookCommand {
        HookCommand {
            run: run.to_string(),
            platforms: Vec::new(),
            on_failure: None,
        }
    }

    static EMPTY_EXTRA_ENV: once_cell::sync::Lazy<HashMap<String, String>> =
        once_cell::sync::Lazy::new(HashMap::new);

    static EMPTY_REDACTOR: once_cell::sync::Lazy<crate::core::redaction::Redactor> =
        once_cell::sync::Lazy::new(crate::core::redaction::Redactor::default);

    fn ctx<'a>(manifest_path: &'a Path, specs: &'a [String]) -> HookContext<'a> {
        HookContext {
            manifest_path,
            installed_specs: specs,
            platform: "windows",
            extra_env: &EMPTY_EXTRA_ENV,
            redactor: &EMPTY_REDACTOR,
        }
    }

    /// A shell command that always succeeds on both cmd and sh.
    fn ok_command() -> &'static str {
        if cfg!(windows) {
            "cmd /c exit 0"
        } else {
            "true"
        }
    }

    /// A shell command that always fails on both cmd and sh.
    fn fail_command() -> &'static str {
        if cfg!(windows) {
            "cmd /c exit 3"
        } else {
            "sh -c 'exit 3'"
        }
    }

    #[test]
    fn platform_filter_matches() {
        let mut scoped = hook("echo hi");
        scoped.platforms = vec!["linux".to_string()];
        assert!(!hook_matches_platform(&scoped, "windows"));
        assert!(hook_matches_platform(&scoped, "linux"));
        assert!(hook_matches_platform(&hook("echo hi"), "anything"));
    }

    #[tokio::test]
    async fn failure_aborts_remaining_hooks_by_default() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let manifest_path = dir.path().join("cognia.toml");
        let specs: Vec<String> = Vec::new();

        let hooks = vec![hook(fail_command()), hook(ok_command())];
        let report = run_hooks(&hooks, &ctx(&manifest_path, &specs)).await;

        assert!(report.aborted);
        assert_eq!(report.outcomes.len(), 1, "second hook must not run");
        assert!(!report.outcomes[0].success);
        assert!(report.failure_summary().is_some());
    }

    #[tokio::test]
    async fn warn_downgrade_continues() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let manifest_path = dir.path().join("cognia.toml");
        let specs: Vec<String> = Vec::new();

        let mut warn_hook = hook(fail_command());
        warn_hook.on_failure = Some("warn".to_string());
        let hooks = vec![warn_hook, hook(ok_command())];
        let report = run_hooks(&hooks, &ctx(&manifest_path, &specs)).await;

        assert!(!report.aborted);
        assert_eq!(report.outcomes.len(), 2);
        assert!(!report.outcomes[0].success);
        assert!(report.outcomes[0].downgraded);
        assert!(report.outcomes[1].success);
        assert!(report.failure_summary().is_none());
    }

    #[tokio::test]
    async fn platform_filtered_hooks_are_recorded_as_skipped() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let manifest_path = dir.path().join("cognia.toml");
        let specs: Vec<String> = Vec::new();

        let mut scoped = hook(fail_command());
        scoped.platforms = vec!["definitely-not-this-platform".to_string()];
        let report = run_hooks(&[scoped], &ctx(&manifest_path, &specs)).await;

        assert!(!report.aborted);
        assert_eq!(report.outcomes.len(), 1);
        assert!(report.outcomes[0].skipped);
        assert!(report.outcomes[0].success);
    }

    #[tokio::test]
    async fn recursion_guard_skips_everything() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let manifest_path = dir.path().join("cognia.toml");
        let specs: Vec<String> = Vec::new();

        std::env::set_var(NO_HOOKS_ENV, "1");
        let report = run_hooks(&[hook(fail_command())], &ctx(&manifest_path, &specs)).await;
        std::env::remove_var(NO_HOOKS_ENV);

        assert!(!report.aborted);
        assert_eq!(report.outcomes.len(), 1);
        assert!(report.outcomes[0].skipped);
    }

    #[tokio::test]
    async fn redactor_masks_captured_output() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let manifest_path = dir.path().join("cognia.toml");
        let specs: Vec<String> = Vec::new();

        let echo = if cfg!(windows) {
            hook("cmd /c echo token=tok-12345")
        } else {
            hook("sh -c 'echo token=tok-12345'")
        };
        let patterns = vec!["*_TOKEN".to_string()];
        let redactor =
            crate::core::redaction::Redactor::new(&patterns, [("API_TOKEN", "tok-12345")]);
        let ctx = HookContext {
            manifest_path: &manifest_path,
            installed_specs: &specs,
            platform: "windows",
            extra_env: &EMPTY_EXTRA_ENV,
            redactor: &redactor,
        };
        let report = run_hooks(&[echo], &ctx).await;
        assert!(report.outcomes[0].success);
        assert!(
            !report.outcomes[0].stdout.contains("tok-12345"),
            "secret leaked: {}",
            report.outcomes[0].stdout
        );
        assert!(report.outcomes[0]
            .stdout
            .contains(crate::core::redaction::REDACTED_MARKER));
    }

    #[tokio::test]
    async fn env_vars_are_injected() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let manifest_path = dir.path().join("cognia.toml");
        let specs = vec!["npm:typescript@5.4.5".to_string()];

        let echo = if cfg!(windows) {
            hook("cmd /c echo %COGNIA_INSTALLED_PACKAGES%")
        } else {
            hook("sh -c 'echo $COGNIA_INSTALLED_PACKAGES'")
        };
        let report = run_hooks(&[echo], &ctx(&manifest_path, &specs)).await;

        assert!(!report.aborted);
        assert!(report.outcomes[0].success);
        assert!(
            report.outcomes[0].stdout.contains("npm:typescript@5.4.5"),
            "stdout was: {}",
            report.outcomes[0].stdout
        );
    }
}
