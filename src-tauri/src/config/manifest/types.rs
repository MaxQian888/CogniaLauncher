use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Declarative manifest filename (project scope: searched upward from cwd).
pub const MANIFEST_FILENAME: &str = "cognia.toml";
/// Machine-scope manifest filename (lives in the app state directory).
pub const GLOBAL_MANIFEST_FILENAME: &str = "cognia.global.toml";

fn default_manifest_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Manifest {
    /// Format version for forward-compat parsing.
    #[serde(default = "default_manifest_version")]
    pub manifest_version: u32,
    #[serde(default)]
    pub project: ProjectInfo,
    #[serde(default)]
    pub environments: HashMap<String, EnvironmentSpec>,
    #[serde(default)]
    pub packages: Vec<PackageDep>,
    #[serde(default)]
    pub custom_packages: Vec<CustomPackageDep>,
    #[serde(default)]
    pub platforms: HashMap<String, PlatformOverride>,
    #[serde(default)]
    pub profiles: HashMap<String, ProfileConfig>,
    #[serde(default)]
    pub hooks: HooksConfig,
    /// UI metadata carried for lossless round-trips of the legacy JSON
    /// export (bookmarks); hand-authored manifests never need it.
    #[serde(default, skip_serializing_if = "ManifestMeta::is_empty")]
    pub meta: ManifestMeta,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ManifestMeta {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub bookmarks: Vec<String>,
}

impl ManifestMeta {
    pub fn is_empty(&self) -> bool {
        self.bookmarks.is_empty()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectInfo {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
}

/// Environment spec; accepts both the legacy plain-string form
/// (`node = "20.11.0"`) and the rich table form. Serializes back to the
/// plain string when only a version is set, keeping hand-written files clean.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(from = "EnvironmentSpecCompat", into = "EnvironmentSpecCompat")]
pub struct EnvironmentSpec {
    pub version: String,
    pub provider: Option<String>,
    pub components: Vec<String>,
    pub targets: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum EnvironmentSpecCompat {
    /// Legacy `node = "20.11.0"` shorthand.
    Version(String),
    Full {
        version: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        provider: Option<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        components: Vec<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        targets: Vec<String>,
    },
}

impl From<EnvironmentSpecCompat> for EnvironmentSpec {
    fn from(compat: EnvironmentSpecCompat) -> Self {
        match compat {
            EnvironmentSpecCompat::Version(version) => EnvironmentSpec {
                version,
                provider: None,
                components: Vec::new(),
                targets: Vec::new(),
            },
            EnvironmentSpecCompat::Full {
                version,
                provider,
                components,
                targets,
            } => EnvironmentSpec {
                version,
                provider,
                components,
                targets,
            },
        }
    }
}

impl From<EnvironmentSpec> for EnvironmentSpecCompat {
    fn from(spec: EnvironmentSpec) -> Self {
        if spec.provider.is_none() && spec.components.is_empty() && spec.targets.is_empty() {
            EnvironmentSpecCompat::Version(spec.version)
        } else {
            EnvironmentSpecCompat::Full {
                version: spec.version,
                provider: spec.provider,
                components: spec.components,
                targets: spec.targets,
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PackageDep {
    Simple(String),
    Detailed(DetailedPackageDep),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetailedPackageDep {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider: Option<String>,
    #[serde(default)]
    pub optional: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub platforms: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomPackageDep {
    pub name: String,
    pub source: PackageSource,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub binaries: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checksum: Option<ChecksumSpec>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub post_install: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackageSource {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub github: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub asset_pattern: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChecksumSpec {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha256: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha512: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PlatformOverride {
    #[serde(default)]
    pub environments: HashMap<String, EnvironmentSpec>,
    #[serde(default)]
    pub packages: Vec<PackageDep>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProfileConfig {
    #[serde(default)]
    pub environments: HashMap<String, EnvironmentSpec>,
    #[serde(default)]
    pub packages: Vec<PackageDep>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct HooksConfig {
    #[serde(default)]
    pub post_install: Vec<HookCommand>,
    #[serde(default)]
    pub pre_update: Vec<HookCommand>,
    #[serde(default)]
    pub post_update: Vec<HookCommand>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HookCommand {
    pub run: String,
    #[serde(default)]
    pub platforms: Vec<String>,
    /// Failure semantics: default (None) aborts the apply/update; `"warn"`
    /// downgrades a failure to a logged warning and continues.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub on_failure: Option<String>,
}
