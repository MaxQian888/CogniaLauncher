use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Reserved `[env]` key carrying the ordered list of dotenv files to load.
pub const ENV_FILES_KEY: &str = "_files";
/// Reserved `[env]` key carrying the dirs to prepend to PATH (project-relative).
pub const ENV_PATH_KEY: &str = "_path";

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
    /// User-defined version aliases: `env_type -> (alias name -> spec)`, e.g.
    /// `[alias.node] my-lts = "20"`. Aliases only NAME a version spec — they are
    /// NOT a code-execution surface, so they are deliberately excluded from the
    /// manifest security hash. v1 supports base + global scope only (no
    /// per-platform / per-profile alias tables).
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub alias: HashMap<String, HashMap<String, String>>,
    #[serde(default)]
    pub hooks: HooksConfig,
    /// Project environment block: static vars + dotenv files + PATH additions,
    /// applied on shell-hook activation. See [`EnvConfig`].
    #[serde(default, skip_serializing_if = "EnvConfig::is_empty")]
    pub env: EnvConfig,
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
    #[serde(default, skip_serializing_if = "EnvConfig::is_empty")]
    pub env: EnvConfig,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProfileConfig {
    #[serde(default)]
    pub environments: HashMap<String, EnvironmentSpec>,
    #[serde(default)]
    pub packages: Vec<PackageDep>,
    #[serde(default, skip_serializing_if = "EnvConfig::is_empty")]
    pub env: EnvConfig,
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

/// Project `[env]` block — environment side effects applied when a directory
/// is activated by the shell hook (mise `[env]` model):
///
/// ```toml
/// [env]
/// DATABASE_URL = "postgres://localhost/dev"  # static var
/// _files = [".env", ".env.local"]            # dotenv files, loaded in order
/// _path  = ["./bin", "./node_modules/.bin"]  # dirs prepended to PATH
/// ```
///
/// Static `vars` override values loaded from `_files`. Because `[env]` can
/// inject arbitrary variables it is part of the manifest security surface
/// (see `core::manifest_trust::manifest_security_hash`).
///
/// `vars` preserves declaration order (mise semantics): env values are
/// resolved top-to-bottom on activation, so a later var may template-reference
/// an earlier one. A value of `false` in the TOML unsets the variable
/// ([`EnvVar::Unset`], mise/proto `KEY = false`); a quoted `"false"` sets the
/// literal string.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct EnvConfig {
    /// Ordered `KEY = value` entries (everything except reserved keys).
    pub vars: IndexMap<String, EnvVar>,
    /// Reserved `_files`: dotenv files to load, in declared order.
    pub files: Vec<String>,
    /// Reserved `_path`: directories to prepend to PATH (project-relative).
    pub path_add: Vec<String>,
}

/// A single `[env]` variable directive: set to a (possibly templated) string,
/// or explicitly unset (`KEY = false`).
#[derive(Debug, Clone, PartialEq)]
pub enum EnvVar {
    Set(String),
    Unset,
}

impl EnvVar {
    /// The raw string value when set (before any template rendering), else None.
    pub fn as_str(&self) -> Option<&str> {
        match self {
            EnvVar::Set(v) => Some(v.as_str()),
            EnvVar::Unset => None,
        }
    }
}

/// Ergonomic comparison so `Set("x")` compares equal to `"x"` in tests/callers.
impl PartialEq<str> for EnvVar {
    fn eq(&self, other: &str) -> bool {
        matches!(self, EnvVar::Set(v) if v == other)
    }
}

impl EnvConfig {
    pub fn is_empty(&self) -> bool {
        self.vars.is_empty() && self.files.is_empty() && self.path_add.is_empty()
    }

    /// Layer `other` on top of `self` (later layer wins): vars override per-key
    /// (an overlay `Unset` overrides a base `Set` and vice-versa, preserving
    /// declaration order), files and path additions concatenate (other last).
    pub fn merge(&mut self, other: &EnvConfig) {
        for (key, value) in &other.vars {
            self.vars.insert(key.clone(), value.clone());
        }
        self.files.extend(other.files.iter().cloned());
        self.path_add.extend(other.path_add.iter().cloned());
    }
}

/// A single `[env]` value: a string (static var / single file or path), a list
/// of strings (the usual form for `_files` / `_path`), or a bool (`false`
/// unsets a variable; `true` is ignored).
#[derive(Deserialize)]
#[serde(untagged)]
enum EnvValue {
    Bool(bool),
    Str(String),
    List(Vec<String>),
}

impl<'de> Deserialize<'de> for EnvConfig {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        // IndexMap preserves TOML document order for the static var entries.
        let raw: IndexMap<String, EnvValue> = IndexMap::deserialize(deserializer)?;
        let mut config = EnvConfig::default();
        for (key, value) in raw {
            match key.as_str() {
                ENV_FILES_KEY => {
                    config.files = match value {
                        EnvValue::List(list) => list,
                        EnvValue::Str(single) => vec![single],
                        EnvValue::Bool(_) => Vec::new(),
                    };
                }
                ENV_PATH_KEY => {
                    config.path_add = match value {
                        EnvValue::List(list) => list,
                        EnvValue::Str(single) => vec![single],
                        EnvValue::Bool(_) => Vec::new(),
                    };
                }
                // Static vars: a string sets the value, `false` unsets it;
                // `true` and list-typed non-reserved keys are ignored (TOML has
                // no env-var array semantics).
                _ => match value {
                    EnvValue::Str(single) => {
                        config.vars.insert(key, EnvVar::Set(single));
                    }
                    EnvValue::Bool(false) => {
                        config.vars.insert(key, EnvVar::Unset);
                    }
                    EnvValue::Bool(true) | EnvValue::List(_) => {}
                },
            }
        }
        Ok(config)
    }
}

impl Serialize for EnvConfig {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        use serde::ser::SerializeMap;

        let mut len = self.vars.len();
        if !self.files.is_empty() {
            len += 1;
        }
        if !self.path_add.is_empty() {
            len += 1;
        }
        let mut map = serializer.serialize_map(Some(len))?;
        // Preserve declaration order for lossless round-trips (the security
        // hash sorts keys independently, so determinism there is unaffected).
        for (key, value) in &self.vars {
            match value {
                EnvVar::Set(v) => map.serialize_entry(key, v)?,
                EnvVar::Unset => map.serialize_entry(key, &false)?,
            }
        }
        if !self.files.is_empty() {
            map.serialize_entry(ENV_FILES_KEY, &self.files)?;
        }
        if !self.path_add.is_empty() {
            map.serialize_entry(ENV_PATH_KEY, &self.path_add)?;
        }
        map.end()
    }
}
