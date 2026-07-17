use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Lock filename next to the project manifest.
pub const LOCKFILE_FILENAME: &str = "cognia.lock";
/// Machine-scope lock filename (lives in the app state directory).
pub const GLOBAL_LOCKFILE_FILENAME: &str = "cognia.global.lock";
/// Current schema version. v2 added `config_hash` (manifest drift
/// detection); v1 lockfiles still parse (`config_hash` reads as None).
pub const CURRENT_LOCKFILE_VERSION: u32 = 2;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Lockfile {
    pub lockfile_version: u32,
    pub generated_at: DateTime<Utc>,
    pub generated_by: String,
    #[serde(default)]
    pub environments: HashMap<String, LockedEnvironment>,
    #[serde(default)]
    pub packages: Vec<LockedPackage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dependency_graph_hash: Option<String>,
    /// sha256 over the manifest's semantically relevant content at the time
    /// the lock was written (devbox ConfigHash model). `None` on lockfiles
    /// predating v2 — frozen mode requires a re-lock in that case.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub config_hash: Option<String>,
}

/// Where a recorded checksum came from — drives the "verified" vs
/// "provider cannot supply a checksum" UI distinction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChecksumSource {
    /// Reported by the provider itself.
    Provider,
    /// Fetched from a registry API (PyPI / npm registry / crates.io).
    Api,
    /// Taken from a release artifact descriptor (GitHub/GitLab releases).
    Artifact,
    /// Computed locally from a downloaded file.
    Computed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LockedEnvironment {
    pub version: String,
    pub provider: String,
    /// Download artifact provenance (URL + published sha256) for directly-
    /// downloaded runtimes (zig, adoptium, …) — absent for shell-out
    /// providers. Frozen applies fail when the source's artifact for the
    /// locked version no longer matches (mise.lock model).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub artifact: Option<LockedArtifact>,
    pub resolved_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LockedPackage {
    pub name: String,
    pub version: String,
    pub provider: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checksum: Option<ChecksumInfo>,
    /// Provenance of `checksum`; absent when no checksum is obtainable
    /// (most shell-out providers).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checksum_source: Option<ChecksumSource>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<LockedSource>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub artifacts: HashMap<String, LockedArtifact>,
    pub resolved_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChecksumInfo {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha256: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha512: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LockedSource {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub github: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tag: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LockedArtifact {
    pub url: String,
    pub checksum: ChecksumInfo,
}
