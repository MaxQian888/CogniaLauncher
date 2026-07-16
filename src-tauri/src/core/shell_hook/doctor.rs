//! Activation diagnostics ("doctor"): assembles a [`ShellIntegrationReport`]
//! from already-gathered facts. `build_report` stays pure (unit-testable);
//! [`gather_report`] does the IO — shared by the `shell_integration_doctor`
//! GUI command and the `cognia hook doctor` CLI.

use super::types::{DoctorCheck, ShellIntegrationReport};

/// Gather every doctor input (hook status, shims/PATH, per-layer chain trust
/// of tracked projects, pinned-but-missing versions) and build the report.
pub async fn gather_report(
    root_dir: std::path::PathBuf,
    projects: Vec<crate::core::project_registry::TrackedProject>,
    env_manager: &crate::core::environment::EnvironmentManager,
) -> ShellIntegrationReport {
    use crate::config::manifest::ManifestChain;
    use crate::core::manifest_trust::{
        canonical_manifest_path, manifest_has_security_content, TrustRegistry, TrustStatus,
    };
    use crate::core::shim::{PathManager, ShimManager};

    // 1. Supported shells that currently have the hook installed.
    let installed_shells: Vec<String> = super::install::all_status()
        .into_iter()
        .filter(|status| status.supported && status.installed)
        .map(|status| status.shell)
        .collect();

    // 2. Shims + PATH integration.
    let (shim_count, shim_dir_in_path) = match ShimManager::new(&root_dir).await {
        Ok(manager) => {
            let count = manager.list_shims().len();
            let in_path = PathManager::new(manager.shim_dir().to_path_buf()).is_in_path();
            (count, in_path)
        }
        Err(_) => (0, false),
    };

    // 3. Tracked-project trust evaluation over the full manifest chain.
    let trust_registry = TrustRegistry::load().await.unwrap_or_default();
    let mut untrusted_projects = Vec::new();
    let mut changed_projects = Vec::new();
    for project in &projects {
        let chain = ManifestChain::discover(std::path::Path::new(&project.path)).await;
        let mut worst: Option<TrustStatus> = None;
        for layer in &chain.layers {
            if !manifest_has_security_content(&layer.manifest) {
                continue;
            }
            let canonical = canonical_manifest_path(&layer.path);
            match trust_registry.evaluate(&canonical, &layer.manifest, false) {
                TrustStatus::Trusted => {}
                status => {
                    worst = Some(match (worst, status) {
                        (Some(TrustStatus::Changed), _) | (_, TrustStatus::Changed) => {
                            TrustStatus::Changed
                        }
                        _ => status,
                    });
                }
            }
        }
        match worst {
            Some(TrustStatus::Changed) => changed_projects.push(project.path.clone()),
            Some(_) => untrusted_projects.push(project.path.clone()),
            None => {}
        }
    }

    // 4. Pinned-but-not-installed (per env type, cached; fuzzy-major match).
    let mut installed_cache: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();
    let mut missing_versions = Vec::new();
    for project in &projects {
        for snapshot in &project.detected {
            if !installed_cache.contains_key(&snapshot.env_type) {
                let versions = env_manager
                    .get_environment(&snapshot.env_type, None)
                    .await
                    .map(|info| {
                        info.installed_versions
                            .into_iter()
                            .map(|v| v.version)
                            .collect::<Vec<_>>()
                    })
                    .unwrap_or_default();
                installed_cache.insert(snapshot.env_type.clone(), versions);
            }
            let installed = &installed_cache[&snapshot.env_type];
            let prefix = format!("{}.", snapshot.version);
            let satisfied = installed
                .iter()
                .any(|v| v == &snapshot.version || v.starts_with(&prefix));
            if !satisfied {
                missing_versions.push(format!(
                    "{}@{} ({})",
                    snapshot.env_type, snapshot.version, project.name
                ));
            }
        }
    }

    build_report(DoctorInputs {
        installed_shells,
        shim_count,
        shim_dir_in_path,
        untrusted_projects,
        changed_projects,
        missing_versions,
    })
}

/// Facts gathered by the command layer for the doctor to evaluate.
#[derive(Debug, Clone, Default)]
pub struct DoctorInputs {
    /// Supported shells that currently have the hook installed.
    pub installed_shells: Vec<String>,
    /// Number of shims Cognia manages.
    pub shim_count: usize,
    /// Whether the shim directory is on PATH.
    pub shim_dir_in_path: bool,
    /// Tracked project paths whose cognia.toml is untrusted (never granted).
    pub untrusted_projects: Vec<String>,
    /// Tracked project paths whose cognia.toml changed since it was trusted.
    pub changed_projects: Vec<String>,
    /// `env@version (project)` entries pinned by a tracked project but not
    /// currently installed.
    pub missing_versions: Vec<String>,
}

const LEVEL_OK: &str = "ok";
const LEVEL_WARN: &str = "warn";

fn worse<'a>(a: &'a str, b: &'a str) -> &'a str {
    // error > warn > ok
    let rank = |l: &str| match l {
        "error" => 2,
        "warn" => 1,
        _ => 0,
    };
    if rank(a) >= rank(b) {
        a
    } else {
        b
    }
}

/// Build the activation diagnostics report from gathered facts.
pub fn build_report(inputs: DoctorInputs) -> ShellIntegrationReport {
    let mut checks: Vec<DoctorCheck> = Vec::new();

    // 1. Hook install state.
    if inputs.installed_shells.is_empty() {
        checks.push(DoctorCheck {
            id: "hook-installed".to_string(),
            level: LEVEL_WARN.to_string(),
            title: "Shell hook not installed".to_string(),
            detail: "No supported shell has the auto-activation hook installed. Install it from the Shell integration panel.".to_string(),
        });
    } else {
        checks.push(DoctorCheck {
            id: "hook-installed".to_string(),
            level: LEVEL_OK.to_string(),
            title: "Shell hook installed".to_string(),
            detail: format!("Installed in: {}", inputs.installed_shells.join(", ")),
        });
    }

    // 1b. Windows: cmd.exe has no prompt/cd hook mechanism (vfox draws the
    //     same line) — surface the shims fallback so cmd users aren't left
    //     wondering why auto-activation never fires there.
    if cfg!(windows) {
        checks.push(DoctorCheck {
            id: "cmd-activation".to_string(),
            level: LEVEL_OK.to_string(),
            title: "cmd.exe uses shims, not auto-activation".to_string(),
            detail: "cmd.exe has no prompt hook, so directory auto-activation only works in PowerShell/bash/zsh/fish. In cmd.exe, put the shim directory on PATH (Shims panel) — shims resolve the project version per invocation.".to_string(),
        });
    }

    // 2. Shim directory on PATH (only relevant when shims exist).
    if inputs.shim_count > 0 && !inputs.shim_dir_in_path {
        checks.push(DoctorCheck {
            id: "shim-path".to_string(),
            level: LEVEL_WARN.to_string(),
            title: "Shim directory not on PATH".to_string(),
            detail: format!(
                "{} shim(s) exist but the shim directory is not on PATH; they will not be found.",
                inputs.shim_count
            ),
        });
    } else if inputs.shim_count > 0 {
        checks.push(DoctorCheck {
            id: "shim-path".to_string(),
            level: LEVEL_OK.to_string(),
            title: "Shim directory on PATH".to_string(),
            detail: format!("{} shim(s) resolvable via PATH.", inputs.shim_count),
        });
    }

    // 3. Shim + hook double-activation conflict (mise doctor model).
    if inputs.shim_count > 0 && !inputs.installed_shells.is_empty() {
        checks.push(DoctorCheck {
            id: "shim-hook-conflict".to_string(),
            level: LEVEL_WARN.to_string(),
            title: "Shims and shell hook both active".to_string(),
            detail: "Both shims and the shell hook are active; versions may resolve twice. Prefer one activation strategy.".to_string(),
        });
    }

    // 4. Untrusted / changed tracked projects.
    let mut untrusted_detail: Vec<String> = Vec::new();
    if !inputs.untrusted_projects.is_empty() {
        untrusted_detail.push(format!(
            "Untrusted: {}",
            inputs.untrusted_projects.join(", ")
        ));
    }
    if !inputs.changed_projects.is_empty() {
        untrusted_detail.push(format!(
            "Changed since trusted: {}",
            inputs.changed_projects.join(", ")
        ));
    }
    if untrusted_detail.is_empty() {
        checks.push(DoctorCheck {
            id: "project-trust".to_string(),
            level: LEVEL_OK.to_string(),
            title: "All tracked projects trusted".to_string(),
            detail: "No tracked project has an untrusted cognia.toml.".to_string(),
        });
    } else {
        checks.push(DoctorCheck {
            id: "project-trust".to_string(),
            level: LEVEL_WARN.to_string(),
            title: "Untrusted tracked projects".to_string(),
            detail: untrusted_detail.join("; "),
        });
    }

    // 5. Pinned-but-not-installed versions across tracked projects.
    if inputs.missing_versions.is_empty() {
        checks.push(DoctorCheck {
            id: "pinned-installed".to_string(),
            level: LEVEL_OK.to_string(),
            title: "Pinned versions installed".to_string(),
            detail: "Every version pinned by a tracked project is installed.".to_string(),
        });
    } else {
        checks.push(DoctorCheck {
            id: "pinned-installed".to_string(),
            level: LEVEL_WARN.to_string(),
            title: "Pinned versions not installed".to_string(),
            detail: format!(
                "Pinned but missing: {}",
                inputs.missing_versions.join(", ")
            ),
        });
    }

    let overall = checks
        .iter()
        .fold(LEVEL_OK, |acc, c| worse(acc, c.level.as_str()))
        .to_string();

    ShellIntegrationReport { checks, overall }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_setup_reports_ok() {
        let report = build_report(DoctorInputs {
            installed_shells: vec!["bash".to_string()],
            shim_count: 0,
            shim_dir_in_path: false,
            untrusted_projects: vec![],
            changed_projects: vec![],
            missing_versions: vec![],
        });
        assert_eq!(report.overall, "ok");
        assert!(report.checks.iter().any(|c| c.id == "hook-installed" && c.level == "ok"));
    }

    #[test]
    fn missing_pinned_versions_warn() {
        let report = build_report(DoctorInputs {
            installed_shells: vec!["bash".to_string()],
            missing_versions: vec!["node@20 (my-app)".to_string()],
            ..Default::default()
        });
        assert_eq!(report.overall, "warn");
        let check = report
            .checks
            .iter()
            .find(|c| c.id == "pinned-installed")
            .unwrap();
        assert_eq!(check.level, "warn");
        assert!(check.detail.contains("node@20 (my-app)"));
    }

    #[test]
    fn no_hook_warns() {
        let report = build_report(DoctorInputs::default());
        assert_eq!(report.overall, "warn");
        assert!(report
            .checks
            .iter()
            .any(|c| c.id == "hook-installed" && c.level == "warn"));
    }

    #[test]
    fn shim_and_hook_conflict_warns() {
        let report = build_report(DoctorInputs {
            installed_shells: vec!["zsh".to_string()],
            shim_count: 3,
            shim_dir_in_path: true,
            ..Default::default()
        });
        assert_eq!(report.overall, "warn");
        assert!(report
            .checks
            .iter()
            .any(|c| c.id == "shim-hook-conflict" && c.level == "warn"));
    }

    #[test]
    fn untrusted_projects_warn() {
        let report = build_report(DoctorInputs {
            installed_shells: vec!["bash".to_string()],
            untrusted_projects: vec!["D:/proj".to_string()],
            ..Default::default()
        });
        assert_eq!(report.overall, "warn");
        let trust = report
            .checks
            .iter()
            .find(|c| c.id == "project-trust")
            .unwrap();
        assert_eq!(trust.level, "warn");
        assert!(trust.detail.contains("D:/proj"));
    }
}
