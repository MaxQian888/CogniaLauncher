//! Tauri commands for per-package install options persistence.
//!
//! Two layers: provider defaults and package overrides, merged field-wise by
//! `InstallOptionsStore::effective` (see `core/install_options.rs`).
//! `package = None` addresses the provider-default layer.

use crate::commands::batch::parse_package_scope_key;
use crate::core::install_options::{PackageInstallOptions, SharedInstallOptionsStore};
use serde::Serialize;
use tauri::State;

/// Resolved view returned to the frontend: the stored layer values plus the
/// effective merge result.
#[derive(Debug, Clone, Serialize)]
pub struct InstallOptionsView {
    pub provider: String,
    pub package: Option<String>,
    pub provider_defaults: Option<PackageInstallOptions>,
    pub package_override: Option<PackageInstallOptions>,
    pub effective: PackageInstallOptions,
    pub has_custom_options: bool,
}

fn resolve_target(provider: Option<String>, package: Option<String>) -> Result<(String, Option<String>), String> {
    // Accept either an explicit provider, or a "provider:package" scoped name.
    match (provider, package) {
        (Some(provider), package) => Ok((provider, package)),
        (None, Some(scoped)) => {
            let (provider, package) = parse_package_scope_key(&scoped);
            let provider =
                provider.ok_or_else(|| "Provider is required (use provider:package)".to_string())?;
            Ok((provider, Some(package)))
        }
        (None, None) => Err("Provider is required".to_string()),
    }
}

/// Read install options for a provider (package = None) or a package.
#[tauri::command]
pub async fn install_options_get(
    provider: Option<String>,
    package: Option<String>,
    store: State<'_, SharedInstallOptionsStore>,
) -> Result<InstallOptionsView, String> {
    let (provider, package) = resolve_target(provider, package)?;
    let store = store.read().await;

    let provider_defaults = store.get_provider_defaults(&provider).cloned();
    let package_override = package
        .as_deref()
        .and_then(|pkg| store.get_package_override(&provider, pkg).cloned());
    let effective = match package.as_deref() {
        Some(pkg) => store.effective(&provider, pkg),
        None => provider_defaults.clone().unwrap_or_default(),
    };
    let has_custom_options = match package.as_deref() {
        Some(pkg) => store.has_package_override(&provider, pkg),
        None => provider_defaults.is_some(),
    };

    Ok(InstallOptionsView {
        provider,
        package,
        provider_defaults,
        package_override,
        effective,
        has_custom_options,
    })
}

/// Write install options for a provider (package = None) or a package.
/// Writing empty options removes the stored entry.
#[tauri::command]
pub async fn install_options_set(
    provider: Option<String>,
    package: Option<String>,
    options: PackageInstallOptions,
    store: State<'_, SharedInstallOptionsStore>,
) -> Result<(), String> {
    let (provider, package) = resolve_target(provider, package)?;

    let mut store = store.write().await;
    match package.as_deref() {
        Some(pkg) => store.set_package_override(&provider, pkg, options),
        None => store.set_provider_defaults(&provider, options),
    }
    store.save().await.map_err(|e| e.to_string())
}

/// Reset install options for a provider (package = None) or a package.
#[tauri::command]
pub async fn install_options_reset(
    provider: Option<String>,
    package: Option<String>,
    store: State<'_, SharedInstallOptionsStore>,
) -> Result<bool, String> {
    let (provider, package) = resolve_target(provider, package)?;

    let mut store = store.write().await;
    let removed = match package.as_deref() {
        Some(pkg) => store.reset_package_override(&provider, pkg),
        None => store.reset_provider_defaults(&provider),
    };
    if removed {
        store.save().await.map_err(|e| e.to_string())?;
    }
    Ok(removed)
}

/// List every package that has custom install options for badge rendering:
/// returns "provider/package" keys.
#[tauri::command]
pub async fn install_options_list_overrides(
    store: State<'_, SharedInstallOptionsStore>,
) -> Result<Vec<String>, String> {
    let store = store.read().await;
    let mut keys: Vec<String> = store.package_overrides.keys().cloned().collect();
    keys.sort();
    Ok(keys)
}
