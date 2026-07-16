use crate::commands::package::{SharedRegistry, SharedSettings};
use crate::config::manifest::ManifestChain;
use crate::core::environment::EnvironmentManager;
use crate::core::manifest_trust::{
    canonical_manifest_path, manifest_has_security_content, TrustRegistry, TrustStatus,
};
use crate::core::project_registry::SharedProjectRegistry;
use crate::core::shim::{PathManager, ShimManager};
use crate::core::shell_hook::{
    self, DoctorInputs, HookInstallStatus, HookResolveOutput, HookSnippet, ShellIntegrationReport,
};
use crate::platform::env::ShellType;
use std::path::Path;
use tauri::State;

fn resolve_shell(shell: Option<String>) -> ShellType {
    shell
        .as_deref()
        .and_then(ShellType::from_id)
        .unwrap_or_else(ShellType::detect)
}

/// Generate the rc-file hook snippet for a shell (defaults to the detected shell).
#[tauri::command]
pub async fn shell_hook_generate(shell: Option<String>) -> Result<HookSnippet, String> {
    Ok(shell_hook::hook_snippet(resolve_shell(shell)))
}

/// Install the hook into the shell's rc file.
#[tauri::command]
pub async fn shell_hook_install(shell: Option<String>) -> Result<HookInstallStatus, String> {
    shell_hook::install_hook(resolve_shell(shell)).await
}

/// Remove the hook from the shell's rc file.
#[tauri::command]
pub async fn shell_hook_uninstall(shell: Option<String>) -> Result<HookInstallStatus, String> {
    shell_hook::uninstall_hook(resolve_shell(shell)).await
}

/// Install status across all known shells.
#[tauri::command]
pub async fn shell_hook_status() -> Result<Vec<HookInstallStatus>, String> {
    Ok(shell_hook::all_status())
}

/// Resolve the activation script for a directory (preview / GUI surface; the
/// functional path is the `cognia hook resolve` CLI invoked by the rc snippet).
#[tauri::command]
pub async fn shell_hook_resolve(
    shell: Option<String>,
    cwd: String,
    registry: State<'_, SharedRegistry>,
) -> Result<HookResolveOutput, String> {
    let manager = EnvironmentManager::new(registry.inner().clone());
    Ok(shell_hook::resolve_hook_output(resolve_shell(shell), Path::new(&cwd), &manager).await)
}

/// Activation diagnostics ("doctor"): hook install state, shim/PATH integration,
/// shim-vs-hook conflicts, and untrusted tracked projects — aggregated into a
/// single report for the Projects view.
#[tauri::command]
pub async fn shell_integration_doctor(
    settings: State<'_, SharedSettings>,
    project_registry: State<'_, SharedProjectRegistry>,
    registry: State<'_, SharedRegistry>,
) -> Result<ShellIntegrationReport, String> {
    // 1. Supported shells that currently have the hook installed.
    let installed_shells: Vec<String> = shell_hook::all_status()
        .into_iter()
        .filter(|status| status.supported && status.installed)
        .map(|status| status.shell)
        .collect();

    // 2. Shims + PATH integration.
    let root_dir = { settings.read().await.get_root_dir() };
    let (shim_count, shim_dir_in_path) = match ShimManager::new(&root_dir).await {
        Ok(manager) => {
            let count = manager.list_shims().len();
            let in_path = PathManager::new(manager.shim_dir().to_path_buf()).is_in_path();
            (count, in_path)
        }
        Err(_) => (0, false),
    };

    // 3. Tracked-project trust evaluation — over the full manifest chain
    //    (cognia.toml + cognia.local.toml ancestor layers), so an untrusted
    //    overlay or ancestor layer flags the project too.
    let projects = { project_registry.read().await.list() };
    let trust_registry = TrustRegistry::load().await.unwrap_or_default();
    let mut untrusted_projects = Vec::new();
    let mut changed_projects = Vec::new();
    for project in projects {
        let chain = ManifestChain::discover(Path::new(&project.path)).await;
        let mut worst: Option<TrustStatus> = None;
        for layer in &chain.layers {
            if !manifest_has_security_content(&layer.manifest) {
                continue;
            }
            let canonical = canonical_manifest_path(&layer.path);
            match trust_registry.evaluate(&canonical, &layer.manifest, false) {
                TrustStatus::Trusted => {}
                status => {
                    // Changed outranks NeedsConfirm for the project-level flag.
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

    // 4. Pinned-but-not-installed: for each tracked project's detected versions,
    //    check whether the version is installed (cached per env_type). A pinned
    //    version is satisfied by an exact match or a same-major prefix (fuzzy
    //    pins like "20" accept "20.11.0").
    let env_manager = EnvironmentManager::new(registry.inner().clone());
    let projects_for_versions = { project_registry.read().await.list() };
    let mut installed_cache: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();
    let mut missing_versions = Vec::new();
    for project in &projects_for_versions {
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

    Ok(shell_hook::build_report(DoctorInputs {
        installed_shells,
        shim_count,
        shim_dir_in_path,
        untrusted_projects,
        changed_projects,
        missing_versions,
    }))
}
