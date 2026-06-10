use crate::provider::ProviderRegistry;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;

/// A single environment detected/pinned within a tracked project, captured as a
/// lightweight snapshot for fast paint in the Projects view.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TrackedEnvSnapshot {
    pub env_type: String,
    pub version: String,
    /// Concrete source label (e.g. `.nvmrc`, `cognia.toml (environments)`).
    pub source: String,
    /// Stable source category (`local`, `manifest`, `global`, `session`).
    pub source_type: String,
}

/// A project the user has chosen to track in the multi-project workspace
/// registry. Identity is the canonicalized filesystem `path`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TrackedProject {
    /// Canonicalized project directory; the registry's primary key.
    pub path: String,
    /// `cognia.toml [project].name`, else the directory basename.
    pub name: String,
    /// Detected/pinned environments captured on the last refresh.
    #[serde(default)]
    pub detected: Vec<TrackedEnvSnapshot>,
    /// The cognia.toml profile currently activated for this project, if any.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_profile: Option<String>,
    /// Lock `config_hash` recorded after the last successful manifest apply.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_applied_lock_hash: Option<String>,
    /// Whether a `cognia.toml` is present in the project directory.
    #[serde(default)]
    pub has_manifest: bool,
    /// RFC3339 timestamp of when the project was added to the registry.
    pub added_at: String,
    /// RFC3339 timestamp bumped on every refresh.
    pub last_seen: String,
}

/// Persistent registry of tracked projects, backed by `projects.json` in the
/// application state directory.
pub struct ProjectRegistry {
    pub(super) projects: HashMap<String, TrackedProject>,
    pub(super) storage_path: PathBuf,
    pub(super) registry: Arc<RwLock<ProviderRegistry>>,
}

/// Shared, reference-counted handle to the project registry.
pub type SharedProjectRegistry = Arc<RwLock<ProjectRegistry>>;
