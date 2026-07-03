use crate::commands::package::{SharedRegistry, SharedSettings};
use crate::config::manifest::{EnvConfig, Manifest, MANIFEST_FILENAME};
use crate::core::manifest_engine::{ApplyOptions, ApplyReport, ManifestScope, PinScope};
use crate::core::manifest_trust::{
    canonical_manifest_path, manifest_has_security_content, manifest_security_hash,
    manifest_security_summary, TrustRegistry, TrustStatus,
};
use crate::core::project_registry::{SharedProjectRegistry, TrackedProject};
use crate::core::shell_hook::ProjectTrustPrompt;
use serde::Serialize;
use std::path::Path;
use tauri::State;

/// Add a project directory to the workspace registry (idempotent).
#[tauri::command]
pub async fn project_add(
    path: String,
    registry: State<'_, SharedProjectRegistry>,
) -> Result<TrackedProject, String> {
    let mut reg = registry.write().await;
    reg.add(&path).await.map_err(|e| e.to_string())
}

/// Remove a project from the workspace registry.
#[tauri::command]
pub async fn project_remove(
    path: String,
    registry: State<'_, SharedProjectRegistry>,
) -> Result<(), String> {
    let mut reg = registry.write().await;
    reg.remove(&path).await.map_err(|e| e.to_string())
}

/// List all tracked projects.
#[tauri::command]
pub async fn project_list(
    registry: State<'_, SharedProjectRegistry>,
) -> Result<Vec<TrackedProject>, String> {
    let reg = registry.read().await;
    Ok(reg.list())
}

/// Get a single tracked project by path.
#[tauri::command]
pub async fn project_get(
    path: String,
    registry: State<'_, SharedProjectRegistry>,
) -> Result<Option<TrackedProject>, String> {
    let reg = registry.read().await;
    Ok(reg.get(&path))
}

/// Rescan a tracked project's detected environments and manifest presence.
#[tauri::command]
pub async fn project_refresh(
    path: String,
    registry: State<'_, SharedProjectRegistry>,
) -> Result<TrackedProject, String> {
    let mut reg = registry.write().await;
    reg.refresh(&path).await.map_err(|e| e.to_string())
}

/// Set (or clear) the cognia.toml profile activated for a project. Validates
/// that the named profile exists in the project's manifest.
#[tauri::command]
pub async fn project_set_active_profile(
    path: String,
    profile: Option<String>,
    registry: State<'_, SharedProjectRegistry>,
) -> Result<TrackedProject, String> {
    if let Some(name) = profile.as_ref() {
        let manifest = Manifest::load_from_dir(Path::new(&path))
            .await
            .map_err(|e| e.to_string())?;
        let exists = manifest
            .map(|m| m.profiles.contains_key(name))
            .unwrap_or(false);
        if !exists {
            return Err(format!("Profile '{}' not found in cognia.toml", name));
        }
    }

    let mut reg = registry.write().await;
    reg.set_active_profile(&path, profile)
        .await
        .map_err(|e| e.to_string())
}

/// Apply a project's active cognia.toml profile: install pinned versions and
/// write tool-native LOCAL pins (project scope), run hooks, rewrite the lock.
/// Reuses the manifest engine wholesale and records the applied config hash.
#[tauri::command]
pub async fn project_apply_profile(
    path: String,
    app_handle: tauri::AppHandle,
    project_registry: State<'_, SharedProjectRegistry>,
    registry: State<'_, SharedRegistry>,
    settings: State<'_, SharedSettings>,
) -> Result<ApplyReport, String> {
    let active_profile = {
        let reg = project_registry.read().await;
        reg.get(&path).and_then(|p| p.active_profile)
    };

    let scope = ManifestScope::Project { dir: path.clone() };
    let options = ApplyOptions {
        profile: active_profile,
        pin_scope: PinScope::Local,
        ..Default::default()
    };

    let report = crate::commands::manifest::manifest_apply(
        scope,
        Some(options),
        app_handle,
        registry,
        settings,
    )
    .await?;

    // Record the config hash we just applied so the Projects view can surface
    // drift (manifest changed since last apply).
    if let Ok(Some(manifest)) = Manifest::load_from_dir(Path::new(&path)).await {
        let hash = manifest.config_hash();
        let mut reg = project_registry.write().await;
        let _ = reg.set_last_applied_lock_hash(&path, Some(hash)).await;
    }

    Ok(report)
}

/// Trust status for a project's cognia.toml security surface (hooks + `[env]`).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectTrustInfo {
    /// One of: `trusted`, `needs_confirm`, `changed`, `no_manifest`,
    /// `no_security` (manifest exists but declares no hooks/`[env]`).
    pub status: String,
    /// Present when status is `needs_confirm` / `changed` — the surface to
    /// review before granting trust.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub prompt: Option<ProjectTrustPrompt>,
}

/// Evaluate the trust status of the cognia.toml nearest to `path`.
async fn project_manifest_trust(path: &str) -> Result<ProjectTrustInfo, String> {
    let manifest_path = match Manifest::find_manifest(Path::new(path)) {
        Some(p) => p,
        None => {
            return Ok(ProjectTrustInfo {
                status: "no_manifest".to_string(),
                prompt: None,
            })
        }
    };
    let manifest = Manifest::load(&manifest_path).await.map_err(|e| e.to_string())?;
    if !manifest_has_security_content(&manifest) {
        return Ok(ProjectTrustInfo {
            status: "no_security".to_string(),
            prompt: None,
        });
    }
    let registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    let canonical = canonical_manifest_path(&manifest_path);
    let info = match registry.evaluate(&canonical, &manifest, false) {
        TrustStatus::Trusted => ProjectTrustInfo {
            status: "trusted".to_string(),
            prompt: None,
        },
        other => {
            let reason = if other == TrustStatus::Changed {
                "changed"
            } else {
                "needs_confirm"
            };
            let summary = manifest_security_summary(&manifest);
            ProjectTrustInfo {
                status: reason.to_string(),
                prompt: Some(ProjectTrustPrompt {
                    manifest_path: canonical,
                    security_hash: manifest_security_hash(&manifest),
                    reason: reason.to_string(),
                    commands: summary.commands,
                    env_keys: summary.env_keys,
                    unset_keys: summary.unset_keys,
                    templated_keys: summary.templated_keys,
                    exec_keys: summary.exec_keys,
                    dotenv_files: summary.dotenv_files,
                    path_additions: summary.path_additions,
                }),
            }
        }
    };
    Ok(info)
}

/// Get the trust status of a project's cognia.toml security surface.
#[tauri::command]
pub async fn project_trust_status(path: String) -> Result<ProjectTrustInfo, String> {
    project_manifest_trust(&path).await
}

/// Grant trust to a project's cognia.toml at its current security hash. After
/// this, shell-hook activation and `manifest apply` run without prompting until
/// the hooks/`[env]` content changes.
#[tauri::command]
pub async fn project_trust(path: String) -> Result<ProjectTrustInfo, String> {
    let manifest_path = Manifest::find_manifest(Path::new(&path))
        .ok_or_else(|| "No cognia.toml found for this project".to_string())?;
    let manifest = Manifest::load(&manifest_path).await.map_err(|e| e.to_string())?;
    if !manifest_has_security_content(&manifest) {
        return Ok(ProjectTrustInfo {
            status: "no_security".to_string(),
            prompt: None,
        });
    }
    let canonical = canonical_manifest_path(&manifest_path);
    let hash = manifest_security_hash(&manifest);
    let mut registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    registry.grant(&canonical, &hash);
    registry.save().await.map_err(|e| e.to_string())?;
    Ok(ProjectTrustInfo {
        status: "trusted".to_string(),
        prompt: None,
    })
}

/// Replace a project's cognia.toml `[env]` block (static vars + dotenv files +
/// PATH additions), preserving all other manifest content. Creates the project-
/// local cognia.toml if absent. Editing the `[env]` block changes the security
/// hash, so a previously-trusted project re-prompts on the next activation.
#[tauri::command]
pub async fn project_set_env(
    path: String,
    vars: std::collections::HashMap<String, String>,
    unset: Vec<String>,
    files: Vec<String>,
    path_add: Vec<String>,
) -> Result<(), String> {
    use crate::config::manifest::EnvVar;
    let dir = Path::new(&path);
    // Write to the project-local manifest (never a parent's), preserving any
    // existing content there.
    let manifest_path = dir.join(MANIFEST_FILENAME);
    let mut manifest = Manifest::load_from_dir(dir)
        .await
        .map_err(|e| e.to_string())?
        .unwrap_or_default();
    // Build the ordered var map: set entries first (sorted for a deterministic
    // file when authored from the GUI), then explicit unsets.
    let mut env_vars: indexmap::IndexMap<String, EnvVar> = indexmap::IndexMap::new();
    let mut set_keys: Vec<String> = vars.keys().cloned().collect();
    set_keys.sort();
    for key in set_keys {
        let value = vars.get(&key).cloned().unwrap_or_default();
        env_vars.insert(key, EnvVar::Set(value));
    }
    for key in unset {
        env_vars.insert(key, EnvVar::Unset);
    }
    manifest.env = EnvConfig {
        vars: env_vars,
        files,
        path_add,
    };
    manifest.save(&manifest_path).await.map_err(|e| e.to_string())
}

/// Revoke trust for a project's cognia.toml. Returns whether an entry existed.
#[tauri::command]
pub async fn project_revoke_trust(path: String) -> Result<bool, String> {
    let manifest_path = Manifest::find_manifest(Path::new(&path))
        .ok_or_else(|| "No cognia.toml found for this project".to_string())?;
    let canonical = canonical_manifest_path(&manifest_path);
    let mut registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    let removed = registry.revoke(&canonical);
    registry.save().await.map_err(|e| e.to_string())?;
    Ok(removed)
}
