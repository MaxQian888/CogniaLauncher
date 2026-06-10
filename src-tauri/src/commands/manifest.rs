//! Declarative manifest commands: read/init (legacy shapes preserved) plus
//! the Brewfile-style lifecycle — dump / check / apply / cleanup / update —
//! and classic JSON export/import conversion.
//!
//! All commands operate on a [`ManifestScope`] (project / global / custom)
//! resolved to `cognia.toml` + `cognia.lock` paths.

use crate::commands::package::{SharedRegistry, SharedSettings};
use crate::config::lockfile::Lockfile;
use crate::config::manifest::Manifest;
use crate::core::environment::EnvironmentManager;
use crate::core::manifest_engine::{
    exported_list_to_manifest, manifest_to_exported_list, resolve_scope, ApplyOptions,
    ApplyReport, CheckReport, CleanupOptions, CleanupReport, DumpOptions, ExportedPackageList,
    ManifestEngine, ManifestPaths, ManifestScope,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use tauri::State;

/// Legacy read shape consumed by the existing frontend/CLI surfaces.
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ManifestInfo {
    pub project_name: Option<String>,
    pub project_version: Option<String>,
    pub environments: HashMap<String, String>,
    pub packages: Vec<String>,
    pub path: String,
}

/// Get the current working directory or a fallback path
fn get_default_project_path() -> PathBuf {
    if let Ok(cwd) = std::env::current_dir() {
        return cwd;
    }

    #[cfg(target_os = "windows")]
    {
        std::env::var("USERPROFILE")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("C:\\"))
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::env::var("HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("/tmp"))
    }
}

fn default_scope(project_path: Option<String>) -> ManifestScope {
    ManifestScope::Project {
        dir: project_path
            .map(PathBuf::from)
            .unwrap_or_else(get_default_project_path)
            .to_string_lossy()
            .to_string(),
    }
}

fn dep_display_spec(dep: &crate::config::manifest::PackageDep) -> String {
    let mut spec = String::new();
    if let Some(provider) = dep.provider() {
        spec.push_str(provider);
        spec.push(':');
    }
    spec.push_str(dep.name());
    if let Some(version) = dep.version() {
        spec.push('@');
        spec.push_str(version);
    }
    spec
}

async fn load_manifest_at(path: &str) -> Result<Manifest, String> {
    Manifest::load(Path::new(path))
        .await
        .map_err(|e| e.to_string())
}

async fn load_lock_at(paths: &ManifestPaths) -> Result<Lockfile, String> {
    if paths.lock_exists {
        Lockfile::load(Path::new(&paths.lock_path))
            .await
            .map_err(|e| e.to_string())
    } else {
        Ok(Lockfile::new())
    }
}

/// Read the project manifest (legacy `ManifestInfo` shape preserved).
#[tauri::command]
pub async fn manifest_read(project_path: Option<String>) -> Result<Option<ManifestInfo>, String> {
    let search_path = project_path
        .map(PathBuf::from)
        .unwrap_or_else(get_default_project_path);

    let Some(manifest_path) = Manifest::find_manifest(&search_path) else {
        return Ok(None);
    };

    let manifest = Manifest::load(&manifest_path)
        .await
        .map_err(|e| e.to_string())?;

    Ok(Some(ManifestInfo {
        project_name: manifest.project.name.clone(),
        project_version: manifest.project.version.clone(),
        environments: manifest
            .environments
            .iter()
            .map(|(env_type, spec)| (env_type.clone(), spec.version.clone()))
            .collect(),
        packages: manifest.packages.iter().map(dep_display_spec).collect(),
        path: manifest_path.to_string_lossy().to_string(),
    }))
}

/// Initialize a new cognia.toml manifest file.
#[tauri::command]
pub async fn manifest_init(project_path: Option<String>) -> Result<(), String> {
    let target_path = project_path
        .map(PathBuf::from)
        .unwrap_or_else(get_default_project_path);

    let manifest_path = target_path.join(crate::config::manifest::MANIFEST_FILENAME);

    if manifest_path.exists() {
        return Err("Manifest file already exists".to_string());
    }

    // NOTE: top-level keys (packages) must precede table headers in TOML —
    // keep the packages example ABOVE [project]/[environments].
    let default_manifest = r#"# Cognia Project Manifest
# Declares the project's environments and packages.
# Lifecycle: dump / check / apply / cleanup (see the Packages page).

manifest_version = 1

# packages = [
#   "typescript",
#   { name = "ripgrep", provider = "cargo", version = "14.1.0" },
# ]

[project]
# name = "my-project"
# version = "0.1.0"

[environments]
# node = "20"
# python = { version = "3.12", provider = "pyenv" }
"#;

    crate::platform::fs::write_file_atomic(&manifest_path, default_manifest.as_bytes())
        .await
        .map_err(|e| format!("Failed to write manifest: {}", e))
}

/// Resolve the manifest/lock paths for a scope.
#[tauri::command]
pub async fn manifest_paths(
    scope: ManifestScope,
    settings: State<'_, SharedSettings>,
) -> Result<ManifestPaths, String> {
    let settings = settings.read().await;
    resolve_scope(&scope, &settings).await.map_err(|e| e.to_string())
}

/// Reverse-engineer a manifest from installed packages and write it.
#[tauri::command]
pub async fn manifest_dump(
    scope: ManifestScope,
    options: Option<DumpOptions>,
    registry: State<'_, SharedRegistry>,
    settings: State<'_, SharedSettings>,
) -> Result<Manifest, String> {
    let settings_snapshot = settings.read().await.clone();
    let paths = resolve_scope(&scope, &settings_snapshot)
        .await
        .map_err(|e| e.to_string())?;

    let existing = if paths.manifest_exists {
        Some(load_manifest_at(&paths.manifest_path).await?)
    } else {
        None
    };

    let engine = ManifestEngine::new(registry.inner().clone(), settings_snapshot);
    let manifest = engine.dump(existing, options.unwrap_or_default()).await;
    manifest
        .save(Path::new(&paths.manifest_path))
        .await
        .map_err(|e| e.to_string())?;
    Ok(manifest)
}

/// Read-only diff between the manifest and the installed state.
#[tauri::command]
pub async fn manifest_check(
    scope: ManifestScope,
    profile: Option<String>,
    registry: State<'_, SharedRegistry>,
    settings: State<'_, SharedSettings>,
) -> Result<CheckReport, String> {
    let settings_snapshot = settings.read().await.clone();
    let paths = resolve_scope(&scope, &settings_snapshot)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.manifest_exists {
        return Err(format!("Manifest not found at {}", paths.manifest_path));
    }

    let manifest = load_manifest_at(&paths.manifest_path).await?;
    let lock = if paths.lock_exists {
        Some(load_lock_at(&paths).await?)
    } else {
        None
    };

    let engine = ManifestEngine::new(registry.inner().clone(), settings_snapshot);
    Ok(engine.check(&manifest, lock.as_ref(), profile.as_deref()).await)
}

/// Install missing manifest entries (respecting the lock unless updating),
/// apply environments, and rewrite the lock from realized versions.
#[tauri::command]
pub async fn manifest_apply(
    scope: ManifestScope,
    options: Option<ApplyOptions>,
    app_handle: tauri::AppHandle,
    registry: State<'_, SharedRegistry>,
    settings: State<'_, SharedSettings>,
) -> Result<ApplyReport, String> {
    let settings_snapshot = settings.read().await.clone();
    let paths = resolve_scope(&scope, &settings_snapshot)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.manifest_exists {
        return Err(format!("Manifest not found at {}", paths.manifest_path));
    }

    let manifest = load_manifest_at(&paths.manifest_path).await?;
    let mut lock = load_lock_at(&paths).await?;

    let engine = ManifestEngine::new(registry.inner().clone(), settings_snapshot);
    let report = engine
        .apply(
            &manifest,
            &mut lock,
            options.unwrap_or_default(),
            Path::new(&paths.manifest_path),
            matches!(scope, ManifestScope::Global),
            paths.lock_exists,
        )
        .await
        .map_err(|e| e.to_string())?;

    if report.lock_written {
        lock.save(Path::new(&paths.lock_path))
            .await
            .map_err(|e| e.to_string())?;
        crate::commands::invalidation::invalidate_package_caches_and_emit(
            settings.inner(),
            &app_handle,
            "manifest_apply",
            None,
            report.planned.clone(),
        )
        .await;
    }

    Ok(report)
}

/// Roll up a project's tool-native LOCAL pins (`.nvmrc`, `.tool-versions`, …)
/// into the `cognia.toml` `[environments]` aggregation layer. Tool-native files
/// remain the source of truth; this only mirrors them into the manifest.
#[tauri::command]
pub async fn manifest_sync_local_pins(
    scope: ManifestScope,
    registry: State<'_, SharedRegistry>,
    settings: State<'_, SharedSettings>,
) -> Result<Manifest, String> {
    let settings_snapshot = settings.read().await.clone();
    let paths = resolve_scope(&scope, &settings_snapshot)
        .await
        .map_err(|e| e.to_string())?;
    let manifest_path = PathBuf::from(&paths.manifest_path);
    let dir = manifest_path
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_else(get_default_project_path);

    let manager = EnvironmentManager::new(registry.inner().clone());
    let detected = manager
        .detect_all_versions(&dir)
        .await
        .map_err(|e| e.to_string())?;

    // Only tool-native local pins (.nvmrc, .tool-versions, …); skip manifest
    // sources (package.json, cognia.toml itself) and global versions.
    let local_pins: Vec<(String, String)> = detected
        .into_iter()
        .filter(|env| env.source_type == "local")
        .map(|env| (env.env_type, env.version))
        .collect();

    // Edit cognia.toml in place with toml_edit so existing comments, ordering
    // and whitespace are preserved (Manifest::save would re-serialize and drop
    // them).
    let existing = if paths.manifest_exists {
        crate::platform::fs::read_file_string(&manifest_path)
            .await
            .map_err(|e| e.to_string())?
    } else {
        String::new()
    };
    let mut doc: toml_edit::DocumentMut = existing
        .parse()
        .map_err(|e| format!("Failed to parse cognia.toml: {}", e))?;
    for (env_type, version) in &local_pins {
        doc["environments"][env_type] = toml_edit::value(version.as_str());
    }
    crate::platform::fs::write_file_string(&manifest_path, &doc.to_string())
        .await
        .map_err(|e| e.to_string())?;

    // Return the reparsed manifest for the frontend.
    load_manifest_at(&paths.manifest_path).await
}

/// List (dry-run) or remove (force) installed packages absent from the manifest.
#[tauri::command]
pub async fn manifest_cleanup(
    scope: ManifestScope,
    options: Option<CleanupOptions>,
    app_handle: tauri::AppHandle,
    registry: State<'_, SharedRegistry>,
    settings: State<'_, SharedSettings>,
) -> Result<CleanupReport, String> {
    let settings_snapshot = settings.read().await.clone();
    let paths = resolve_scope(&scope, &settings_snapshot)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.manifest_exists {
        return Err(format!("Manifest not found at {}", paths.manifest_path));
    }

    let manifest = load_manifest_at(&paths.manifest_path).await?;
    let engine = ManifestEngine::new(registry.inner().clone(), settings_snapshot);
    let report = engine
        .cleanup(&manifest, options.unwrap_or_default())
        .await
        .map_err(|e| e.to_string())?;

    if !report.dry_run && !report.removed.is_empty() {
        crate::commands::invalidation::invalidate_package_caches_and_emit(
            settings.inner(),
            &app_handle,
            "manifest_cleanup",
            None,
            report.removed.clone(),
        )
        .await;
    }

    Ok(report)
}

/// Update manifest packages: stay-in-range (rewrite lock) or `bump = true`
/// (also rewrite exact manifest pins).
#[tauri::command]
pub async fn manifest_update(
    scope: ManifestScope,
    bump: Option<bool>,
    packages: Option<Vec<String>>,
    app_handle: tauri::AppHandle,
    registry: State<'_, SharedRegistry>,
    settings: State<'_, SharedSettings>,
) -> Result<ApplyReport, String> {
    let settings_snapshot = settings.read().await.clone();
    let paths = resolve_scope(&scope, &settings_snapshot)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.manifest_exists {
        return Err(format!("Manifest not found at {}", paths.manifest_path));
    }

    let mut manifest = load_manifest_at(&paths.manifest_path).await?;
    let mut lock = load_lock_at(&paths).await?;
    let bump = bump.unwrap_or(false);

    let engine = ManifestEngine::new(registry.inner().clone(), settings_snapshot);
    let report = engine
        .update(
            &mut manifest,
            &mut lock,
            bump,
            packages,
            Path::new(&paths.manifest_path),
            matches!(scope, ManifestScope::Global),
        )
        .await
        .map_err(|e| e.to_string())?;

    if report.lock_written {
        lock.save(Path::new(&paths.lock_path))
            .await
            .map_err(|e| e.to_string())?;
        if bump {
            manifest
                .save(Path::new(&paths.manifest_path))
                .await
                .map_err(|e| e.to_string())?;
        }
        crate::commands::invalidation::invalidate_package_caches_and_emit(
            settings.inner(),
            &app_handle,
            "manifest_update",
            None,
            report.planned.clone(),
        )
        .await;
    }

    Ok(report)
}

/// Trust status of a manifest's hooks (for the GUI trust dialog).
#[derive(Debug, Serialize)]
pub struct TrustStatusReport {
    pub manifest_path: String,
    pub hooks_present: bool,
    pub hooks_hash: String,
    pub commands: Vec<String>,
    pub status: crate::core::manifest_trust::TrustStatus,
}

/// Read the trust status of the scope's manifest hooks.
#[tauri::command]
pub async fn manifest_trust_status(
    scope: ManifestScope,
    settings: State<'_, SharedSettings>,
) -> Result<TrustStatusReport, String> {
    use crate::core::manifest_trust::{
        canonical_manifest_path, hooks_content_hash, manifest_has_hooks, manifest_hook_commands,
        TrustRegistry,
    };
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.manifest_exists {
        return Err(format!("Manifest not found at {}", paths.manifest_path));
    }
    let manifest = load_manifest_at(&paths.manifest_path).await?;
    let registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    let canonical = canonical_manifest_path(Path::new(&paths.manifest_path));
    let status = registry.evaluate(&canonical, &manifest, matches!(scope, ManifestScope::Global));
    Ok(TrustStatusReport {
        manifest_path: canonical,
        hooks_present: manifest_has_hooks(&manifest),
        hooks_hash: hooks_content_hash(&manifest),
        commands: manifest_hook_commands(&manifest),
        status,
    })
}

/// Grant trust for the manifest's CURRENT hooks content. `hooks_hash` must
/// match what the manifest hashes to right now — a stale hash (file edited
/// between prompt and confirm) is rejected so the user re-reviews.
#[tauri::command]
pub async fn manifest_trust_grant(
    scope: ManifestScope,
    hooks_hash: String,
    settings: State<'_, SharedSettings>,
) -> Result<(), String> {
    use crate::core::manifest_trust::{canonical_manifest_path, hooks_content_hash, TrustRegistry};
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.manifest_exists {
        return Err(format!("Manifest not found at {}", paths.manifest_path));
    }
    let manifest = load_manifest_at(&paths.manifest_path).await?;
    let current_hash = hooks_content_hash(&manifest);
    if current_hash != hooks_hash {
        return Err(
            "Manifest hooks changed since the prompt was shown; review them again".to_string(),
        );
    }
    let canonical = canonical_manifest_path(Path::new(&paths.manifest_path));
    let mut registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    registry.grant(&canonical, &current_hash);
    registry.save().await.map_err(|e| e.to_string())
}

/// Revoke a manifest's trust grant.
#[tauri::command]
pub async fn manifest_trust_revoke(
    scope: ManifestScope,
    settings: State<'_, SharedSettings>,
) -> Result<bool, String> {
    use crate::core::manifest_trust::{canonical_manifest_path, TrustRegistry};
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    let canonical = canonical_manifest_path(Path::new(&paths.manifest_path));
    let mut registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    let removed = registry.revoke(&canonical);
    registry.save().await.map_err(|e| e.to_string())?;
    Ok(removed)
}

/// List the profile names declared in the manifest (for the GUI selector).
#[tauri::command]
pub async fn manifest_list_profiles(
    scope: ManifestScope,
    settings: State<'_, SharedSettings>,
) -> Result<Vec<String>, String> {
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.manifest_exists {
        return Ok(Vec::new());
    }
    let manifest = load_manifest_at(&paths.manifest_path).await?;
    let mut profiles: Vec<String> = manifest.profiles.keys().cloned().collect();
    profiles.sort();
    Ok(profiles)
}

/// Read the lockfile for a scope (None when absent).
#[tauri::command]
pub async fn manifest_lock_read(
    scope: ManifestScope,
    settings: State<'_, SharedSettings>,
) -> Result<Option<Lockfile>, String> {
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.lock_exists {
        return Ok(None);
    }
    Lockfile::load(Path::new(&paths.lock_path))
        .await
        .map(Some)
        .map_err(|e| e.to_string())
}

/// Convert the manifest into the classic JSON export shape.
#[tauri::command]
pub async fn manifest_export_classic(
    scope: ManifestScope,
    settings: State<'_, SharedSettings>,
) -> Result<ExportedPackageList, String> {
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    if !paths.manifest_exists {
        return Err(format!("Manifest not found at {}", paths.manifest_path));
    }
    let manifest = load_manifest_at(&paths.manifest_path).await?;
    Ok(manifest_to_exported_list(
        &manifest,
        &chrono::Utc::now().to_rfc3339(),
    ))
}

/// Convert a classic JSON export into a manifest and write it.
#[tauri::command]
pub async fn manifest_import_classic(
    scope: ManifestScope,
    list: ExportedPackageList,
    settings: State<'_, SharedSettings>,
) -> Result<Manifest, String> {
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    let manifest = exported_list_to_manifest(&list);
    manifest
        .save(Path::new(&paths.manifest_path))
        .await
        .map_err(|e| e.to_string())?;
    Ok(manifest)
}
