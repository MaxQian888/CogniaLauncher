//! Per-package install options persistence (UniGetUI-inspired).
//!
//! Two layers, merged field-wise:
//!
//! 1. **Provider defaults** — options applied to every package of a provider
//!    (e.g. "always pass --no-cache to pip").
//! 2. **Package overrides** — options for one `(provider, package)` pair.
//!    `Some` fields and non-empty arg lists win over the provider default;
//!    `overrides_provider_defaults = true` skips the provider layer entirely.
//!
//! Custom CLI arguments are kept separate per operation
//! (install / update / uninstall) because the same package frequently needs
//! different flags for each. Arg lists REPLACE the lower layer (no append).
//!
//! Persisted as JSON at `<cognia>/state/install_options.json` with the same
//! atomic-write + quarantine pattern as `core/history.rs`.

use crate::error::{CogniaError, CogniaResult};
use crate::platform::fs;
use crate::provider::node_base::{normalize_node_package_name, normalize_node_provider_id};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;

#[cfg(test)]
static TEST_OPTIONS_PATH_OVERRIDE: once_cell::sync::Lazy<std::sync::Mutex<Option<PathBuf>>> =
    once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

/// Persisted install options. Every field is optional: `None` (or an empty
/// arg list) means "inherit from the next layer down".
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackageInstallOptions {
    /// Symbolic version preference ("latest" | "stable" | exact version).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version_preference: Option<String>,
    /// Opt in to pre-release/nightly builds when the provider supports them.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prerelease: Option<bool>,
    /// Installation scope ("user" | "machine" | "project").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scope: Option<String>,
    /// Target architecture (e.g. "x64", "arm64").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub architecture: Option<String>,
    /// Custom installation directory.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_location: Option<String>,
    /// Extra CLI arguments, separated per operation. Non-empty lists replace
    /// (never append to) the provider-default list.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub custom_args_install: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub custom_args_update: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub custom_args_uninstall: Vec<String>,
    /// Skip artifact integrity checks (reserved for queue retry modes).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub skip_integrity: Option<bool>,
    /// Run the provider's interactive (windowed) installer when supported.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub interactive: Option<bool>,
    /// Run the operation elevated (admin/sudo).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub run_elevated: Option<bool>,
    /// When true on a package override, provider defaults are NOT merged in.
    #[serde(default)]
    pub overrides_provider_defaults: bool,
}

/// Which operation an `InstallRequest` is being built for — selects the
/// matching custom-args list.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InstallOptionsOperation {
    Install,
    Update,
}

impl PackageInstallOptions {
    pub fn is_empty(&self) -> bool {
        self == &PackageInstallOptions::default()
    }

    /// The custom-args list matching `operation`.
    pub fn args_for(&self, operation: InstallOptionsOperation) -> &[String] {
        match operation {
            InstallOptionsOperation::Install => &self.custom_args_install,
            InstallOptionsOperation::Update => &self.custom_args_update,
        }
    }

    /// Project these persisted options onto a provider `InstallRequest`.
    /// Explicit request values (an already-set version) are never overridden.
    pub fn apply_to_install_request(
        &self,
        request: &mut crate::provider::InstallRequest,
        operation: InstallOptionsOperation,
    ) {
        if request.version.is_none() {
            if let Some(preference) = self.version_preference.as_deref() {
                // Symbolic preferences ("latest"/"stable") keep version = None;
                // a concrete preference pins the request.
                if !matches!(preference, "latest" | "stable") {
                    request.version = Some(preference.to_string());
                }
            }
        }
        if request.scope.is_none() {
            request.scope = self.scope.clone();
        }
        if request.architecture.is_none() {
            request.architecture = self.architecture.clone();
        }
        if request.custom_location.is_none() {
            request.custom_location = self.custom_location.clone();
        }
        if request.extra_args.is_empty() {
            request.extra_args = self.args_for(operation).to_vec();
        }
        request.prerelease |= self.prerelease.unwrap_or(false);
        request.interactive |= self.interactive.unwrap_or(false);
        request.run_elevated |= self.run_elevated.unwrap_or(false);
        request.skip_integrity |= self.skip_integrity.unwrap_or(false);
    }

    /// Project these persisted options onto a provider `UninstallRequest`.
    pub fn apply_to_uninstall_request(&self, request: &mut crate::provider::UninstallRequest) {
        if request.extra_args.is_empty() {
            request.extra_args = self.custom_args_uninstall.clone();
        }
        request.run_elevated |= self.run_elevated.unwrap_or(false);
    }

    /// Merge `overlay` on top of `self`: overlay's `Some` fields and
    /// non-empty arg lists win; everything else falls through.
    fn merged_with(&self, overlay: &PackageInstallOptions) -> PackageInstallOptions {
        PackageInstallOptions {
            version_preference: overlay
                .version_preference
                .clone()
                .or_else(|| self.version_preference.clone()),
            prerelease: overlay.prerelease.or(self.prerelease),
            scope: overlay.scope.clone().or_else(|| self.scope.clone()),
            architecture: overlay
                .architecture
                .clone()
                .or_else(|| self.architecture.clone()),
            custom_location: overlay
                .custom_location
                .clone()
                .or_else(|| self.custom_location.clone()),
            custom_args_install: if overlay.custom_args_install.is_empty() {
                self.custom_args_install.clone()
            } else {
                overlay.custom_args_install.clone()
            },
            custom_args_update: if overlay.custom_args_update.is_empty() {
                self.custom_args_update.clone()
            } else {
                overlay.custom_args_update.clone()
            },
            custom_args_uninstall: if overlay.custom_args_uninstall.is_empty() {
                self.custom_args_uninstall.clone()
            } else {
                overlay.custom_args_uninstall.clone()
            },
            skip_integrity: overlay.skip_integrity.or(self.skip_integrity),
            interactive: overlay.interactive.or(self.interactive),
            run_elevated: overlay.run_elevated.or(self.run_elevated),
            overrides_provider_defaults: overlay.overrides_provider_defaults,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct InstallOptionsStore {
    /// Provider-level defaults, keyed by provider id.
    #[serde(default)]
    pub provider_defaults: HashMap<String, PackageInstallOptions>,
    /// Package-level overrides, keyed by "provider/package".
    #[serde(default)]
    pub package_overrides: HashMap<String, PackageInstallOptions>,
}

pub type SharedInstallOptionsStore = Arc<RwLock<InstallOptionsStore>>;

fn package_key(provider: &str, package: &str) -> String {
    format!(
        "{}/{}",
        normalize_node_provider_id(provider),
        normalize_node_package_name(package)
    )
}

impl InstallOptionsStore {
    fn options_path() -> Option<PathBuf> {
        #[cfg(test)]
        if let Ok(guard) = TEST_OPTIONS_PATH_OVERRIDE.lock() {
            if let Some(path) = guard.clone() {
                return Some(path);
            }
        }
        fs::get_cognia_dir().map(|dir| dir.join("state").join("install_options.json"))
    }

    pub async fn load() -> CogniaResult<Self> {
        let path = Self::options_path().ok_or_else(|| {
            CogniaError::Config("Could not determine install options path".into())
        })?;

        if !fs::exists(&path).await {
            return Ok(Self::default());
        }

        let content = fs::read_file_string(&path).await?;
        match serde_json::from_str::<InstallOptionsStore>(&content) {
            Ok(store) => Ok(store),
            Err(parse_err) => {
                let timestamp = chrono::Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
                let backup =
                    path.with_file_name(format!("install_options.corrupt.{}.json", timestamp));
                if let Err(quarantine_err) = fs::move_file(&path, &backup).await {
                    log::warn!(
                        "Failed to quarantine malformed install options at {:?}: {}",
                        path,
                        quarantine_err
                    );
                }
                log::warn!(
                    "Recovered from malformed install options at {:?}: {}",
                    path,
                    parse_err
                );
                Ok(Self::default())
            }
        }
    }

    pub async fn save(&self) -> CogniaResult<()> {
        let path = Self::options_path().ok_or_else(|| {
            CogniaError::Config("Could not determine install options path".into())
        })?;

        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).await?;
        }

        let content = serde_json::to_string_pretty(self).map_err(|e| {
            CogniaError::Config(format!("Failed to serialize install options: {}", e))
        })?;
        fs::write_file_atomic(&path, content.as_bytes()).await?;
        Ok(())
    }

    pub fn get_provider_defaults(&self, provider: &str) -> Option<&PackageInstallOptions> {
        self.provider_defaults
            .get(&normalize_node_provider_id(provider))
    }

    pub fn set_provider_defaults(&mut self, provider: &str, options: PackageInstallOptions) {
        let key = normalize_node_provider_id(provider);
        if options.is_empty() {
            self.provider_defaults.remove(&key);
        } else {
            self.provider_defaults.insert(key, options);
        }
    }

    pub fn get_package_override(&self, provider: &str, package: &str) -> Option<&PackageInstallOptions> {
        self.package_overrides.get(&package_key(provider, package))
    }

    pub fn set_package_override(&mut self, provider: &str, package: &str, options: PackageInstallOptions) {
        let key = package_key(provider, package);
        if options.is_empty() {
            self.package_overrides.remove(&key);
        } else {
            self.package_overrides.insert(key, options);
        }
    }

    pub fn reset_package_override(&mut self, provider: &str, package: &str) -> bool {
        self.package_overrides
            .remove(&package_key(provider, package))
            .is_some()
    }

    pub fn reset_provider_defaults(&mut self, provider: &str) -> bool {
        self.provider_defaults
            .remove(&normalize_node_provider_id(provider))
            .is_some()
    }

    /// Resolve the effective options for `(provider, package)`:
    /// provider defaults overlaid by the package override (field-wise), unless
    /// the override opts out of the provider layer entirely.
    pub fn effective(&self, provider: &str, package: &str) -> PackageInstallOptions {
        let defaults = self.get_provider_defaults(provider);
        let overlay = self.get_package_override(provider, package);

        match (defaults, overlay) {
            (_, Some(overlay)) if overlay.overrides_provider_defaults => overlay.clone(),
            (Some(defaults), Some(overlay)) => defaults.merged_with(overlay),
            (Some(defaults), None) => defaults.clone(),
            (None, Some(overlay)) => overlay.clone(),
            (None, None) => PackageInstallOptions::default(),
        }
    }

    /// Whether a package has its own (non-empty) override entry.
    pub fn has_package_override(&self, provider: &str, package: &str) -> bool {
        self.get_package_override(provider, package).is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn opts(scope: Option<&str>, install_args: &[&str], overrides: bool) -> PackageInstallOptions {
        PackageInstallOptions {
            scope: scope.map(str::to_string),
            custom_args_install: install_args.iter().map(|s| s.to_string()).collect(),
            overrides_provider_defaults: overrides,
            ..PackageInstallOptions::default()
        }
    }

    #[test]
    fn effective_merges_package_override_over_provider_defaults() {
        let mut store = InstallOptionsStore::default();
        store.set_provider_defaults(
            "npm",
            PackageInstallOptions {
                scope: Some("user".into()),
                prerelease: Some(false),
                custom_args_install: vec!["--no-fund".into()],
                custom_args_update: vec!["--no-audit".into()],
                ..PackageInstallOptions::default()
            },
        );
        store.set_package_override(
            "npm",
            "typescript",
            PackageInstallOptions {
                prerelease: Some(true),
                custom_args_install: vec!["--legacy-peer-deps".into()],
                ..PackageInstallOptions::default()
            },
        );

        let effective = store.effective("npm", "typescript");
        // Override wins where set
        assert_eq!(effective.prerelease, Some(true));
        // Args REPLACE, never append
        assert_eq!(effective.custom_args_install, vec!["--legacy-peer-deps"]);
        // Unset fields fall through to provider defaults
        assert_eq!(effective.scope.as_deref(), Some("user"));
        assert_eq!(effective.custom_args_update, vec!["--no-audit"]);
    }

    #[test]
    fn overrides_provider_defaults_skips_provider_layer() {
        let mut store = InstallOptionsStore::default();
        store.set_provider_defaults("npm", opts(Some("machine"), &["--global-flag"], false));
        store.set_package_override("npm", "tool", opts(Some("user"), &[], true));

        let effective = store.effective("npm", "tool");
        assert_eq!(effective.scope.as_deref(), Some("user"));
        assert!(
            effective.custom_args_install.is_empty(),
            "provider defaults must not leak through when overridden"
        );
    }

    #[test]
    fn effective_without_override_returns_provider_defaults() {
        let mut store = InstallOptionsStore::default();
        store.set_provider_defaults("pip", opts(Some("user"), &["--no-cache-dir"], false));

        let effective = store.effective("pip", "requests");
        assert_eq!(effective.scope.as_deref(), Some("user"));
        assert_eq!(effective.custom_args_install, vec!["--no-cache-dir"]);

        let untouched = store.effective("cargo", "ripgrep");
        assert!(untouched.is_empty());
    }

    #[test]
    fn keys_are_normalized_and_empty_options_remove_entries() {
        let mut store = InstallOptionsStore::default();
        store.set_package_override("NPM", "  @Types/Node ", opts(Some("user"), &[], false));
        assert!(store.has_package_override("npm", "@types/node"));

        // Writing empty options removes the entry instead of storing noise.
        store.set_package_override("npm", "@types/node", PackageInstallOptions::default());
        assert!(!store.has_package_override("npm", "@types/node"));

        store.set_provider_defaults("PIP", opts(Some("user"), &[], false));
        assert!(store.get_provider_defaults("pip").is_some());
        store.set_provider_defaults("pip", PackageInstallOptions::default());
        assert!(store.get_provider_defaults("pip").is_none());
    }

    #[tokio::test]
    async fn persistence_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("install_options.json");
        {
            let mut guard = TEST_OPTIONS_PATH_OVERRIDE.lock().unwrap();
            *guard = Some(path.clone());
        }

        let mut store = InstallOptionsStore::default();
        store.set_provider_defaults("npm", opts(Some("user"), &["--no-fund"], false));
        store.set_package_override("npm", "typescript", opts(None, &["--save-exact"], false));
        store.save().await.unwrap();

        let reloaded = InstallOptionsStore::load().await.unwrap();
        assert_eq!(
            reloaded.effective("npm", "typescript").custom_args_install,
            vec!["--save-exact"]
        );
        assert_eq!(
            reloaded.effective("npm", "other").custom_args_install,
            vec!["--no-fund"]
        );

        {
            let mut guard = TEST_OPTIONS_PATH_OVERRIDE.lock().unwrap();
            *guard = None;
        }
    }

    #[test]
    fn serde_skips_empty_fields() {
        let options = PackageInstallOptions {
            scope: Some("user".into()),
            ..PackageInstallOptions::default()
        };
        let json = serde_json::to_string(&options).unwrap();
        assert_eq!(json, r#"{"scope":"user","overrides_provider_defaults":false}"#);

        // Unknown/missing fields deserialize to defaults (forward compat).
        let parsed: PackageInstallOptions = serde_json::from_str("{}").unwrap();
        assert!(parsed.is_empty());
    }
}
