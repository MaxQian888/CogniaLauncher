//! Tauri commands for the three-tier package pin model and ignored updates.
//!
//! Replaces the legacy boolean pin commands (`package_pin` / `package_unpin` /
//! `get_pinned_packages`, kept as delegating shims in `commands/batch.rs`).
//! Legacy settings pins are dual-written for one release so an app rollback
//! still sees its pins.

use crate::commands::batch::parse_package_scope_key;
use crate::commands::package::SharedSettings;
use crate::core::package_pins::{
    gating_pattern_is_valid, IgnoredUpdate, PackagePin, PinKind, SharedPinStore,
};
use tauri::State;

fn scoped_settings_key(provider: &Option<String>, package: &str) -> String {
    provider
        .as_ref()
        .map(|provider_id| format!("{provider_id}:{package}"))
        .unwrap_or_else(|| package.to_string())
}

/// Create or replace a pin for a package.
///
/// `name` accepts `provider:package` or a bare package name (any provider).
/// `Gating` pins require a valid wildcard pattern such as `1.2.*`.
#[tauri::command]
pub async fn pin_set(
    name: String,
    kind: PinKind,
    gated_version_pattern: Option<String>,
    note: Option<String>,
    pin_store: State<'_, SharedPinStore>,
    settings: State<'_, SharedSettings>,
) -> Result<PackagePin, String> {
    let (provider, package) = parse_package_scope_key(&name);
    if package.is_empty() {
        return Err("Package name must not be empty".to_string());
    }

    let pattern = match kind {
        PinKind::Gating => {
            let pattern = gated_version_pattern
                .as_deref()
                .map(str::trim)
                .filter(|p| !p.is_empty())
                .ok_or_else(|| "Gating pins require a version pattern (e.g. 1.2.*)".to_string())?;
            if !gating_pattern_is_valid(pattern) {
                return Err(format!(
                    "Invalid gating pattern '{}': use dot-separated numbers and wildcards (e.g. 1.2.*)",
                    pattern
                ));
            }
            Some(pattern.to_string())
        }
        _ => None,
    };

    let pin = PackagePin {
        provider: provider.clone().unwrap_or_default(),
        package: package.clone(),
        kind,
        gated_version_pattern: pattern,
        created_at: chrono::Utc::now().to_rfc3339(),
        note: note.filter(|n| !n.trim().is_empty()),
    };

    {
        let mut store = pin_store.write().await;
        store.set_pin(pin.clone());
        store.save().await.map_err(|e| e.to_string())?;
    }

    // Dual-write the legacy settings map (rollback safety window).
    {
        let mut settings_guard = settings.write().await;
        settings_guard
            .provider_settings
            .pinned_packages
            .insert(scoped_settings_key(&provider, &package), None);
        if provider.is_some() {
            settings_guard
                .provider_settings
                .pinned_packages
                .remove(&package);
        }
        settings_guard.save().await.map_err(|e| e.to_string())?;
    }

    Ok(pin)
}

/// Remove the pin for a package. A bare name removes pins across providers.
#[tauri::command]
pub async fn pin_remove(
    name: String,
    pin_store: State<'_, SharedPinStore>,
    settings: State<'_, SharedSettings>,
) -> Result<bool, String> {
    let (provider, package) = parse_package_scope_key(&name);

    let removed = {
        let mut store = pin_store.write().await;
        let removed = store.remove_pin(provider.as_deref().unwrap_or(""), &package);
        if removed {
            store.save().await.map_err(|e| e.to_string())?;
        }
        removed
    };

    // Dual-write removal into the legacy settings map.
    {
        let mut settings_guard = settings.write().await;
        settings_guard
            .provider_settings
            .pinned_packages
            .remove(&scoped_settings_key(&provider, &package));
        settings_guard
            .provider_settings
            .pinned_packages
            .remove(&package);
        settings_guard.save().await.map_err(|e| e.to_string())?;
    }

    Ok(removed)
}

/// List every pin with its kind, pattern and note.
#[tauri::command]
pub async fn pin_list(pin_store: State<'_, SharedPinStore>) -> Result<Vec<PackagePin>, String> {
    let store = pin_store.read().await;
    let mut pins = store.pins.clone();
    pins.sort_by(|a, b| {
        a.provider
            .cmp(&b.provider)
            .then_with(|| a.package.cmp(&b.package))
    });
    Ok(pins)
}

/// Ignore one version of a package (`ignored_version = "x.y.z"`) or the whole
/// package (`ignored_version = "*"`).
#[tauri::command]
pub async fn ignored_update_add(
    name: String,
    ignored_version: String,
    pin_store: State<'_, SharedPinStore>,
) -> Result<(), String> {
    let (provider, package) = parse_package_scope_key(&name);
    if package.is_empty() {
        return Err("Package name must not be empty".to_string());
    }
    let version = ignored_version.trim();
    if version.is_empty() {
        return Err("Ignored version must not be empty (use \"*\" for the whole package)".into());
    }

    let mut store = pin_store.write().await;
    store.add_ignored(provider.as_deref().unwrap_or(""), &package, version);
    store.save().await.map_err(|e| e.to_string())
}

/// Stop ignoring updates. Without `ignored_version`, every ignore entry for
/// the package is removed.
#[tauri::command]
pub async fn ignored_update_remove(
    name: String,
    ignored_version: Option<String>,
    pin_store: State<'_, SharedPinStore>,
) -> Result<bool, String> {
    let (provider, package) = parse_package_scope_key(&name);

    let mut store = pin_store.write().await;
    let removed = store.remove_ignored(
        provider.as_deref().unwrap_or(""),
        &package,
        ignored_version.as_deref(),
    );
    if removed {
        store.save().await.map_err(|e| e.to_string())?;
    }
    Ok(removed)
}

/// List every ignored-update entry.
#[tauri::command]
pub async fn ignored_update_list(
    pin_store: State<'_, SharedPinStore>,
) -> Result<Vec<IgnoredUpdate>, String> {
    let store = pin_store.read().await;
    let mut ignored = store.ignored.clone();
    ignored.sort_by(|a, b| {
        a.provider
            .cmp(&b.provider)
            .then_with(|| a.package.cmp(&b.package))
            .then_with(|| a.ignored_version.cmp(&b.ignored_version))
    });
    Ok(ignored)
}
