use crate::commands::package::{SharedRegistry, SharedSettings};
use crate::core::environment::EnvironmentManager;
use crate::core::project_registry::SharedProjectRegistry;
use crate::core::shell_hook::{
    self, HookInstallStatus, HookResolveOutput, HookSnippet, ShellIntegrationReport,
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
/// single report for the Projects view. The gathering lives in
/// `core::shell_hook::gather_report` (shared with `cognia hook doctor`).
#[tauri::command]
pub async fn shell_integration_doctor(
    settings: State<'_, SharedSettings>,
    project_registry: State<'_, SharedProjectRegistry>,
    registry: State<'_, SharedRegistry>,
) -> Result<ShellIntegrationReport, String> {
    let root_dir = { settings.read().await.get_root_dir() };
    let projects = { project_registry.read().await.list() };
    let env_manager = EnvironmentManager::new(registry.inner().clone());
    Ok(shell_hook::gather_report(root_dir, projects, &env_manager).await)
}
