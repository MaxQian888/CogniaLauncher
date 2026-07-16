use crate::commands::package::{SharedRegistry, SharedSettings};
use crate::config::manifest::{EnvConfig, Manifest, ManifestChain, ManifestLayer, MANIFEST_FILENAME};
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
        // Profiles may be declared in any chain layer (ancestor cognia.toml
        // or a local overlay) — validate against the merged effective view.
        let chain = ManifestChain::discover(Path::new(&path)).await;
        if !chain.merged().profiles.contains_key(name) {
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
    // drift (manifest changed since last apply). Hash the merged chain — the
    // same effective view the apply ran over.
    let chain = ManifestChain::discover(Path::new(&path)).await;
    if !chain.is_empty() {
        let hash = chain.merged().config_hash();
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

/// Build the review prompt payload for one chain layer.
fn layer_trust_prompt(layer: &ManifestLayer, reason: &str) -> ProjectTrustPrompt {
    let summary = manifest_security_summary(&layer.manifest);
    ProjectTrustPrompt {
        manifest_path: canonical_manifest_path(&layer.path),
        security_hash: manifest_security_hash(&layer.manifest),
        reason: reason.to_string(),
        commands: summary.commands,
        env_keys: summary.env_keys,
        unset_keys: summary.unset_keys,
        templated_keys: summary.templated_keys,
        exec_keys: summary.exec_keys,
        dotenv_files: summary.dotenv_files,
        path_additions: summary.path_additions,
        venvs: summary.venvs,
        tasks: summary.tasks,
    }
}

/// Find the nearest untrusted layer in a project's manifest chain, if any.
async fn nearest_untrusted_layer(
    chain: &ManifestChain,
) -> Result<Option<(usize, TrustStatus)>, String> {
    if !chain
        .layers
        .iter()
        .any(|layer| manifest_has_security_content(&layer.manifest))
    {
        return Ok(None);
    }
    let registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    for (index, layer) in chain.layers.iter().enumerate().rev() {
        if !manifest_has_security_content(&layer.manifest) {
            continue;
        }
        let canonical = canonical_manifest_path(&layer.path);
        match registry.evaluate(&canonical, &layer.manifest, false) {
            TrustStatus::Trusted => {}
            status => return Ok(Some((index, status))),
        }
    }
    Ok(None)
}

/// Evaluate the trust status of a project's manifest chain (every
/// `cognia.toml` / `cognia.local.toml` layer up the ancestor tree). Reports
/// the nearest untrusted layer's prompt when one exists.
async fn project_manifest_trust(path: &str) -> Result<ProjectTrustInfo, String> {
    let chain = ManifestChain::discover(Path::new(path)).await;
    if chain.is_empty() {
        return Ok(ProjectTrustInfo {
            status: "no_manifest".to_string(),
            prompt: None,
        });
    }
    if !chain
        .layers
        .iter()
        .any(|layer| manifest_has_security_content(&layer.manifest))
    {
        return Ok(ProjectTrustInfo {
            status: "no_security".to_string(),
            prompt: None,
        });
    }
    let info = match nearest_untrusted_layer(&chain).await? {
        None => ProjectTrustInfo {
            status: "trusted".to_string(),
            prompt: None,
        },
        Some((index, status)) => {
            let reason = if status == TrustStatus::Changed {
                "changed"
            } else {
                "needs_confirm"
            };
            ProjectTrustInfo {
                status: reason.to_string(),
                prompt: Some(layer_trust_prompt(&chain.layers[index], reason)),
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

/// Grant trust for one layer of a project's manifest chain at its current
/// security hash. `manifest_path` targets a specific layer file; when absent,
/// the NEAREST UNTRUSTED layer is granted — exactly the layer whose prompt
/// `project_trust_status` returned, so review and grant always match. Returns
/// the re-evaluated chain status (a further untrusted ancestor surfaces as
/// the next prompt).
#[tauri::command]
pub async fn project_trust(
    path: String,
    manifest_path: Option<String>,
) -> Result<ProjectTrustInfo, String> {
    let chain = ManifestChain::discover(Path::new(&path)).await;
    if chain.is_empty() {
        return Err("No cognia.toml found for this project".to_string());
    }

    let target: Option<&ManifestLayer> = match manifest_path.as_deref() {
        Some(explicit) => {
            let canonical = canonical_manifest_path(Path::new(explicit));
            let layer = chain
                .layers
                .iter()
                .find(|layer| canonical_manifest_path(&layer.path) == canonical)
                .ok_or_else(|| format!("{} is not part of this project's manifest chain", explicit))?;
            Some(layer)
        }
        None => nearest_untrusted_layer(&chain)
            .await?
            .map(|(index, _)| &chain.layers[index]),
    };

    let Some(layer) = target else {
        // Nothing untrusted (or no security content anywhere) — report as-is.
        return project_manifest_trust(&path).await;
    };
    if !manifest_has_security_content(&layer.manifest) {
        return Ok(ProjectTrustInfo {
            status: "no_security".to_string(),
            prompt: None,
        });
    }
    let canonical = canonical_manifest_path(&layer.path);
    let hash = manifest_security_hash(&layer.manifest);
    let mut registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    registry.grant(&canonical, &hash);
    registry.save().await.map_err(|e| e.to_string())?;
    project_manifest_trust(&path).await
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
        // The GUI editor does not manage `_venv` yet — preserve a hand-
        // authored declaration instead of silently dropping it on save.
        venv: manifest.env.venv.clone(),
    };
    manifest.save(&manifest_path).await.map_err(|e| e.to_string())
}

/// Revoke trust for a project's manifest chain — every layer's grant is
/// removed (revoking is always safe). Returns whether any entry existed.
#[tauri::command]
pub async fn project_revoke_trust(path: String) -> Result<bool, String> {
    let chain = ManifestChain::discover(Path::new(&path)).await;
    if chain.is_empty() {
        return Err("No cognia.toml found for this project".to_string());
    }
    let mut registry = TrustRegistry::load().await.map_err(|e| e.to_string())?;
    let mut removed = false;
    for layer in &chain.layers {
        removed |= registry.revoke(&canonical_manifest_path(&layer.path));
    }
    registry.save().await.map_err(|e| e.to_string())?;
    Ok(removed)
}

// ── Config-chain inspector (mise `cfg` GUI equivalent) ──────────────

/// One manifest layer in the chain report.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfigChainLayer {
    pub path: String,
    pub dir: String,
    /// `project` | `local`.
    pub kind: String,
    /// `trusted` | `needs_confirm` | `changed` | `no_security`.
    pub trust: String,
}

/// One effective key with the layer file that decided it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChainProvenanceEntry {
    pub name: String,
    /// Effective value ([env] values are redaction-masked by name).
    pub value: String,
    /// The deciding layer's file path.
    pub layer_path: String,
}

/// Full "why is this active" report for a directory: layers (with trust),
/// parse errors, and per-key provenance for versions, env vars, tasks and
/// aliases.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfigChainReport {
    pub config_root: Option<String>,
    pub layers: Vec<ConfigChainLayer>,
    pub errors: Vec<ChainProvenanceEntry>,
    pub environments: Vec<ChainProvenanceEntry>,
    pub env_vars: Vec<ChainProvenanceEntry>,
    pub tasks: Vec<ChainProvenanceEntry>,
    pub aliases: Vec<ChainProvenanceEntry>,
    /// Lifecycle/apply hooks per layer (`kind: command`). Hooks CONCATENATE
    /// across layers (unlike the per-key sections), so entries repeat the
    /// hook kind per defining layer.
    pub hooks: Vec<ChainProvenanceEntry>,
}

/// Inspect the manifest chain governing `path`: which file decided every
/// effective environment pin, `[env]` var, task and alias (mise `cfg` as a
/// structured report).
#[tauri::command]
pub async fn project_config_chain(path: String) -> Result<ConfigChainReport, String> {
    use crate::config::manifest::EnvVar;

    let dir = Path::new(&path);
    let chain = ManifestChain::discover(dir).await;
    let registry = TrustRegistry::load().await.unwrap_or_default();

    let mut layers = Vec::new();
    for layer in &chain.layers {
        let trust = if !manifest_has_security_content(&layer.manifest) {
            "no_security".to_string()
        } else {
            match registry.evaluate(
                &canonical_manifest_path(&layer.path),
                &layer.manifest,
                false,
            ) {
                crate::core::manifest_trust::TrustStatus::Trusted => "trusted".to_string(),
                crate::core::manifest_trust::TrustStatus::Changed => "changed".to_string(),
                crate::core::manifest_trust::TrustStatus::NeedsConfirm => {
                    "needs_confirm".to_string()
                }
            }
        };
        layers.push(ConfigChainLayer {
            path: layer.path.to_string_lossy().to_string(),
            dir: layer.dir.to_string_lossy().to_string(),
            kind: match layer.kind {
                crate::config::manifest::ManifestLayerKind::Project => "project".to_string(),
                crate::config::manifest::ManifestLayerKind::Local => "local".to_string(),
            },
            trust,
        });
    }

    // Per-key provenance: iterate outer→near, last writer wins (matching the
    // merge semantics exactly).
    let platform = format!("{:?}", crate::platform::env::current_platform()).to_lowercase();
    let redaction_patterns: Vec<String> = chain.merged().redactions;
    let mut environments: std::collections::BTreeMap<String, ChainProvenanceEntry> =
        std::collections::BTreeMap::new();
    let mut env_vars: std::collections::BTreeMap<String, ChainProvenanceEntry> =
        std::collections::BTreeMap::new();
    let mut tasks: std::collections::BTreeMap<String, ChainProvenanceEntry> =
        std::collections::BTreeMap::new();
    let mut aliases: std::collections::BTreeMap<String, ChainProvenanceEntry> =
        std::collections::BTreeMap::new();
    let mut hooks: Vec<ChainProvenanceEntry> = Vec::new();
    for layer in &chain.layers {
        let layer_path = layer.path.to_string_lossy().to_string();
        for (env_type, spec) in layer.manifest.get_effective_environments(&platform, None) {
            environments.insert(
                env_type.clone(),
                ChainProvenanceEntry {
                    name: env_type,
                    value: spec.version,
                    layer_path: layer_path.clone(),
                },
            );
        }
        for (key, value) in &layer.manifest.get_effective_env(&platform, None).vars {
            let display = match value {
                EnvVar::Unset => "(unset)".to_string(),
                EnvVar::Set(v) => {
                    if redaction_patterns
                        .iter()
                        .any(|pattern| crate::core::redaction::pattern_matches(pattern, key))
                    {
                        crate::core::redaction::REDACTED_MARKER.to_string()
                    } else {
                        v.clone()
                    }
                }
            };
            env_vars.insert(
                key.clone(),
                ChainProvenanceEntry {
                    name: key.clone(),
                    value: display,
                    layer_path: layer_path.clone(),
                },
            );
        }
        for (name, task) in &layer.manifest.tasks {
            tasks.insert(
                name.clone(),
                ChainProvenanceEntry {
                    name: name.clone(),
                    value: task.run.join(" && "),
                    layer_path: layer_path.clone(),
                },
            );
        }
        for (env_type, table) in &layer.manifest.alias {
            for (alias, spec) in table {
                let key = format!("{}:{}", env_type, alias);
                aliases.insert(
                    key.clone(),
                    ChainProvenanceEntry {
                        name: key,
                        value: spec.clone(),
                        layer_path: layer_path.clone(),
                    },
                );
            }
        }
        let hook_groups: [(&str, &Vec<crate::config::manifest::HookCommand>); 5] = [
            ("post_install", &layer.manifest.hooks.post_install),
            ("pre_update", &layer.manifest.hooks.pre_update),
            ("post_update", &layer.manifest.hooks.post_update),
            ("enter", &layer.manifest.hooks.enter),
            ("leave", &layer.manifest.hooks.leave),
        ];
        for (kind, commands) in hook_groups {
            for hook in commands {
                hooks.push(ChainProvenanceEntry {
                    name: kind.to_string(),
                    value: hook.run.clone(),
                    layer_path: layer_path.clone(),
                });
            }
        }
    }

    Ok(ConfigChainReport {
        config_root: chain
            .config_root()
            .map(|root| root.to_string_lossy().to_string()),
        errors: chain
            .errors
            .iter()
            .map(|(path, error)| ChainProvenanceEntry {
                name: path.to_string_lossy().to_string(),
                value: error.clone(),
                layer_path: path.to_string_lossy().to_string(),
            })
            .collect(),
        layers,
        environments: environments.into_values().collect(),
        env_vars: env_vars.into_values().collect(),
        tasks: tasks.into_values().collect(),
        aliases: aliases.into_values().collect(),
        hooks,
    })
}
