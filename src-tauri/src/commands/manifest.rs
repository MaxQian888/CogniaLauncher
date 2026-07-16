//! Declarative manifest commands: read/init (legacy shapes preserved) plus
//! the Brewfile-style lifecycle — dump / check / apply / cleanup / update —
//! and classic JSON export/import conversion.
//!
//! All commands operate on a [`ManifestScope`] (project / global / custom)
//! resolved to `cognia.toml` + `cognia.lock` paths.

use crate::commands::package::{SharedRegistry, SharedSettings};
use crate::config::lockfile::Lockfile;
use crate::config::manifest::{Manifest, ManifestChain};
use crate::core::environment::EnvironmentManager;
use crate::core::manifest_engine::{
    exported_list_to_manifest, load_scope_chain, manifest_to_exported_list, resolve_scope,
    ApplyOptions, ApplyReport, CheckReport, CleanupOptions, CleanupReport, DumpOptions,
    ExportedPackageList, ManifestEngine, ManifestPaths, ManifestScope,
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

/// Load the scope's manifest chain, erroring when no layer exists at all.
async fn load_chain_required(
    scope: &ManifestScope,
    paths: &ManifestPaths,
) -> Result<ManifestChain, String> {
    let chain = load_scope_chain(scope, paths)
        .await
        .map_err(|e| e.to_string())?;
    if chain.is_empty() {
        return Err(format!("Manifest not found at {}", paths.manifest_path));
    }
    Ok(chain)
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

/// Read the project manifest (legacy `ManifestInfo` shape preserved). The
/// content reflects the merged layer chain (ancestors + local overlay); the
/// path points at the nearest project layer.
#[tauri::command]
pub async fn manifest_read(project_path: Option<String>) -> Result<Option<ManifestInfo>, String> {
    let search_path = project_path
        .map(PathBuf::from)
        .unwrap_or_else(get_default_project_path);

    let chain = ManifestChain::discover(&search_path).await;
    let Some(anchor) = chain.nearest_project().or_else(|| chain.nearest()) else {
        return Ok(None);
    };
    let path = anchor.path.to_string_lossy().to_string();
    let merged = chain.merged();

    Ok(Some(ManifestInfo {
        project_name: merged.project.name.clone(),
        project_version: merged.project.version.clone(),
        environments: merged
            .environments
            .iter()
            .map(|(env_type, spec)| (env_type.clone(), spec.version.clone()))
            .collect(),
        packages: merged.packages.iter().map(dep_display_spec).collect(),
        path,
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
#
# Personal per-machine overrides go in `cognia.local.toml` next to this file
# (same schema, wins over this file, keep it out of version control — add
# `cognia.local.toml` to your .gitignore).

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
    let chain = load_chain_required(&scope, &paths).await?;
    let merged = chain.merged();
    let lock = if paths.lock_exists {
        Some(load_lock_at(&paths).await?)
    } else {
        None
    };

    let engine = ManifestEngine::new(registry.inner().clone(), settings_snapshot);
    Ok(engine.check(&merged, lock.as_ref(), profile.as_deref()).await)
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
    let chain = load_chain_required(&scope, &paths).await?;
    let mut lock = load_lock_at(&paths).await?;

    let engine = ManifestEngine::new(registry.inner().clone(), settings_snapshot);
    let report = engine
        .apply(
            &chain,
            &mut lock,
            options.unwrap_or_default(),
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
    let mut chain = load_chain_required(&scope, &paths).await?;
    let mut lock = load_lock_at(&paths).await?;
    let bump = bump.unwrap_or(false);

    let engine = ManifestEngine::new(registry.inner().clone(), settings_snapshot);
    let outcome = engine
        .update(
            &mut chain,
            &mut lock,
            bump,
            packages,
            matches!(scope, ManifestScope::Global),
        )
        .await
        .map_err(|e| e.to_string())?;
    let report = outcome.report;

    if report.lock_written {
        lock.save(Path::new(&paths.lock_path))
            .await
            .map_err(|e| e.to_string())?;
        // Bumped pins are written back to the layer file that defines each of
        // them (a cognia.local.toml pin stays in the local overlay).
        for path in &outcome.bumped_files {
            if let Some(layer) = chain.layers.iter().find(|layer| &layer.path == path) {
                layer
                    .manifest
                    .save(path)
                    .await
                    .map_err(|e| e.to_string())?;
            }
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

/// Trust status of a manifest's security surface (for the GUI trust dialog).
#[derive(Debug, Serialize)]
pub struct TrustStatusReport {
    pub manifest_path: String,
    pub hooks_present: bool,
    /// The layer's CURRENT security hash (hooks + `[env]` surface) — the same
    /// hash [`TrustRegistry::evaluate`] compares against, and the value to
    /// pass back to `manifest_trust_grant`. (Field name kept for the existing
    /// frontend contract.)
    pub hooks_hash: String,
    pub commands: Vec<String>,
    pub status: crate::core::manifest_trust::TrustStatus,
}

/// Read the trust status of the scope's manifest security surface, evaluated
/// over the full layer chain. Reports the NEAREST UNTRUSTED layer when one
/// exists (the actionable one); otherwise the nearest layer with security
/// content; otherwise the nearest layer.
#[tauri::command]
pub async fn manifest_trust_status(
    scope: ManifestScope,
    settings: State<'_, SharedSettings>,
) -> Result<TrustStatusReport, String> {
    use crate::core::manifest_trust::{
        canonical_manifest_path, manifest_has_hooks, manifest_has_security_content,
        manifest_security_hash, manifest_security_lines, TrustRegistry, TrustStatus,
    };
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    let chain = load_chain_required(&scope, &paths).await?;
    let registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    let default_trusted = matches!(scope, ManifestScope::Global);

    // Nearest-first: the first untrusted layer wins the report.
    let mut fallback: Option<(&crate::config::manifest::ManifestLayer, TrustStatus)> = None;
    for layer in chain.layers.iter().rev() {
        let canonical = canonical_manifest_path(&layer.path);
        let status = registry.evaluate(&canonical, &layer.manifest, default_trusted);
        if status != TrustStatus::Trusted {
            return Ok(TrustStatusReport {
                manifest_path: canonical,
                hooks_present: manifest_has_hooks(&layer.manifest),
                hooks_hash: manifest_security_hash(&layer.manifest),
                commands: manifest_security_lines(&layer.manifest),
                status,
            });
        }
        let prefer = manifest_has_security_content(&layer.manifest)
            && !fallback
                .as_ref()
                .map(|(l, _)| manifest_has_security_content(&l.manifest))
                .unwrap_or(false);
        if fallback.is_none() || prefer {
            fallback = Some((layer, status));
        }
    }
    let (layer, status) = fallback.ok_or_else(|| "Manifest chain is empty".to_string())?;
    Ok(TrustStatusReport {
        manifest_path: canonical_manifest_path(&layer.path),
        hooks_present: manifest_has_hooks(&layer.manifest),
        hooks_hash: manifest_security_hash(&layer.manifest),
        commands: manifest_security_lines(&layer.manifest),
        status,
    })
}

/// Grant trust for the layer whose CURRENT security surface hashes to
/// `hooks_hash` — the hash identifies the layer, so the grant lands on
/// exactly the surface the user reviewed. A stale hash (file edited between
/// prompt and confirm) matches no layer and is rejected so the user
/// re-reviews.
#[tauri::command]
pub async fn manifest_trust_grant(
    scope: ManifestScope,
    hooks_hash: String,
    settings: State<'_, SharedSettings>,
) -> Result<(), String> {
    use crate::core::manifest_trust::{
        canonical_manifest_path, manifest_security_hash, TrustRegistry,
    };
    let settings = settings.read().await;
    let paths = resolve_scope(&scope, &settings)
        .await
        .map_err(|e| e.to_string())?;
    let chain = load_chain_required(&scope, &paths).await?;
    let Some(layer) = chain
        .layers
        .iter()
        .find(|layer| manifest_security_hash(&layer.manifest) == hooks_hash)
    else {
        return Err(
            "Manifest security surface changed since the prompt was shown; review it again"
                .to_string(),
        );
    };
    let canonical = canonical_manifest_path(&layer.path);
    let mut registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    registry.grant(&canonical, &hooks_hash);
    registry.save().await.map_err(|e| e.to_string())
}

/// Revoke the trust grants of every layer in the scope's chain.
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
    let chain = load_scope_chain(&scope, &paths)
        .await
        .map_err(|e| e.to_string())?;
    let mut registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    let mut removed = false;
    // Cover the resolved scope path too (an entry may outlive its file).
    removed |= registry.revoke(&canonical_manifest_path(Path::new(&paths.manifest_path)));
    for layer in &chain.layers {
        removed |= registry.revoke(&canonical_manifest_path(&layer.path));
    }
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
    let chain = load_scope_chain(&scope, &paths)
        .await
        .map_err(|e| e.to_string())?;
    if chain.is_empty() {
        return Ok(Vec::new());
    }
    let mut profiles: Vec<String> = chain.merged().profiles.keys().cloned().collect();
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
    let chain = load_chain_required(&scope, &paths).await?;
    Ok(manifest_to_exported_list(
        &chain.merged(),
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
