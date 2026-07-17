use super::types::*;
use crate::config::manifest::ManifestChain;
use crate::core::environment::EnvironmentManager;
use crate::error::{CogniaError, CogniaResult};
use crate::provider::ProviderRegistry;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::RwLock;

const PROJECTS_FILE: &str = "projects.json";

/// Read a tracked project's active profile straight from `projects.json`,
/// without constructing a full registry (no provider-registry dependency).
/// Used by shell-hook activation to honor the active profile's `[env]` block in
/// both the CLI (`cognia hook resolve`) and the GUI preview command. Returns
/// `None` when the project is untracked or has no active profile.
pub async fn read_active_profile(project_dir: &Path) -> Option<String> {
    let state_dir = crate::config::Settings::load().await.ok()?.get_state_dir();
    let file = state_dir.join(PROJECTS_FILE);
    if !file.exists() {
        return None;
    }
    let content = crate::platform::fs::read_file_string(&file).await.ok()?;
    let projects: std::collections::HashMap<String, TrackedProject> =
        serde_json::from_str(&content).ok()?;
    let key = canonical_key(&project_dir.to_string_lossy());
    projects.get(&key).and_then(|p| p.active_profile.clone())
}

/// Canonicalize a path into a stable registry key. Falls back to a cleaned
/// form of the input when the path does not exist on disk yet. On Windows the
/// `\\?\` verbatim prefix is stripped so keys match the plain paths the
/// frontend folder picker produces.
pub(super) fn canonical_key(path: &str) -> String {
    let p = Path::new(path);
    match std::fs::canonicalize(p) {
        Ok(canon) => strip_verbatim(&canon),
        Err(_) => strip_verbatim(p),
    }
}

fn strip_verbatim(path: &Path) -> String {
    let s = path.to_string_lossy().to_string();
    #[cfg(windows)]
    {
        if let Some(stripped) = s.strip_prefix(r"\\?\") {
            return stripped.to_string();
        }
    }
    s
}

fn basename(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string())
}

fn now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339()
}

impl ProjectRegistry {
    pub fn new(storage_path: PathBuf, registry: Arc<RwLock<ProviderRegistry>>) -> Self {
        Self {
            projects: std::collections::HashMap::new(),
            storage_path,
            registry,
        }
    }

    /// Load tracked projects from `projects.json`.
    pub async fn load(&mut self) -> CogniaResult<()> {
        let file = self.storage_path.join(PROJECTS_FILE);
        if file.exists() {
            let content = crate::platform::fs::read_file_string(&file).await?;
            self.projects = serde_json::from_str(&content).map_err(|e| {
                CogniaError::Parse(format!("Failed to parse projects registry: {}", e))
            })?;
        }
        Ok(())
    }

    /// Persist tracked projects to `projects.json`.
    pub async fn save(&self) -> CogniaResult<()> {
        let file = self.storage_path.join(PROJECTS_FILE);
        if let Some(parent) = file.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        let content = serde_json::to_string_pretty(&self.projects).map_err(|e| {
            CogniaError::Parse(format!("Failed to serialize projects registry: {}", e))
        })?;
        crate::platform::fs::write_file_string(&file, &content).await?;
        Ok(())
    }

    pub fn list(&self) -> Vec<TrackedProject> {
        let mut projects: Vec<TrackedProject> = self.projects.values().cloned().collect();
        projects.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        projects
    }

    pub fn get(&self, path: &str) -> Option<TrackedProject> {
        self.projects.get(&canonical_key(path)).cloned()
    }

    /// Add a project to the registry. Idempotent: re-adding an existing project
    /// refreshes it instead of duplicating.
    pub async fn add(&mut self, path: &str) -> CogniaResult<TrackedProject> {
        let key = canonical_key(path);
        if self.projects.contains_key(&key) {
            return self.refresh(&key).await;
        }

        let dir = PathBuf::from(&key);
        if !dir.is_dir() {
            return Err(CogniaError::Config(format!(
                "Project path is not a directory: {}",
                key
            )));
        }

        // The full layer chain governs the project: an ancestor cognia.toml or
        // a local overlay counts as manifest presence too (mise hierarchy).
        let chain = ManifestChain::discover(&dir).await;
        let has_manifest = !chain.is_empty();
        let name = chain
            .merged()
            .project
            .name
            .filter(|n| !n.trim().is_empty())
            .unwrap_or_else(|| basename(&key));

        let now = now_rfc3339();
        let mut project = TrackedProject {
            path: key.clone(),
            name,
            detected: Vec::new(),
            active_profile: None,
            last_applied_lock_hash: None,
            has_manifest,
            added_at: now.clone(),
            last_seen: now,
        };
        project.detected = self.detect_snapshots(&dir).await;

        self.projects.insert(key.clone(), project.clone());
        self.save().await?;
        Ok(project)
    }

    pub async fn remove(&mut self, path: &str) -> CogniaResult<()> {
        let key = canonical_key(path);
        if self.projects.remove(&key).is_some() {
            self.save().await?;
        }
        Ok(())
    }

    /// Rescan a tracked project's detected environments and manifest presence.
    pub async fn refresh(&mut self, path: &str) -> CogniaResult<TrackedProject> {
        let key = canonical_key(path);
        let dir = PathBuf::from(&key);
        let detected = self.detect_snapshots(&dir).await;
        let has_manifest = !ManifestChain::discover(&dir).await.is_empty();

        let project = self.projects.get_mut(&key).ok_or_else(|| {
            CogniaError::Config(format!("Project is not tracked: {}", key))
        })?;
        project.detected = detected;
        project.has_manifest = has_manifest;
        project.last_seen = now_rfc3339();
        let snapshot = project.clone();
        self.save().await?;
        Ok(snapshot)
    }

    /// Persist the cognia.toml profile activated for a project.
    pub async fn set_active_profile(
        &mut self,
        path: &str,
        profile: Option<String>,
    ) -> CogniaResult<TrackedProject> {
        let key = canonical_key(path);
        let project = self.projects.get_mut(&key).ok_or_else(|| {
            CogniaError::Config(format!("Project is not tracked: {}", key))
        })?;
        project.active_profile = profile;
        project.last_seen = now_rfc3339();
        let snapshot = project.clone();
        self.save().await?;
        Ok(snapshot)
    }

    /// Record the lock config hash captured after a successful manifest apply.
    pub async fn set_last_applied_lock_hash(
        &mut self,
        path: &str,
        hash: Option<String>,
    ) -> CogniaResult<()> {
        let key = canonical_key(path);
        if let Some(project) = self.projects.get_mut(&key) {
            project.last_applied_lock_hash = hash;
            self.save().await?;
        }
        Ok(())
    }

    async fn detect_snapshots(&self, dir: &Path) -> Vec<TrackedEnvSnapshot> {
        let manager = EnvironmentManager::new(self.registry.clone());
        match manager.detect_all_versions(dir).await {
            Ok(detected) => detected
                .into_iter()
                .map(|d| TrackedEnvSnapshot {
                    env_type: d.env_type,
                    version: d.version,
                    source: d.source,
                    source_type: d.source_type,
                })
                .collect(),
            Err(_) => Vec::new(),
        }
    }
}

/// Create a shared project registry handle.
pub fn create_shared_project_registry(
    storage_path: PathBuf,
    registry: Arc<RwLock<ProviderRegistry>>,
) -> SharedProjectRegistry {
    Arc::new(RwLock::new(ProjectRegistry::new(storage_path, registry)))
}
