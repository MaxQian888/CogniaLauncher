//! Three-tier package pin model and ignored-updates store.
//!
//! Inspired by winget's pin system (Pinning / Blocking / Gating) and
//! UniGetUI's ignored-updates model:
//!
//! - `Pinning` — soft pin: excluded from routine upgrades, but an explicit
//!   upgrade of the package overrides it.
//! - `Blocking` — hard pin: excluded from all upgrades until removed.
//! - `Gating` — version-range gate (wildcard pattern such as `1.2.*`):
//!   upgrades are allowed only within the matched range.
//! - `IgnoredUpdate` — skip a single version (`ignored_version = "x.y.z"`)
//!   or the whole package (`ignored_version = "*"`); unlike a pin, ignoring
//!   one version still surfaces the next release.
//!
//! Persisted as JSON at `<cognia>/state/pins.json` following the same
//! atomic-write + corrupt-file-quarantine pattern as `core/history.rs`.
//! Legacy pins stored in `Settings.provider_settings.pinned_packages`
//! migrate to `Pinning` entries on first load.

use crate::config::Settings;
use crate::error::{CogniaError, CogniaResult};
use crate::platform::fs;
use crate::provider::node_base::{normalize_node_package_name, normalize_node_provider_id};
use crate::resolver::Version;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;

#[cfg(test)]
static TEST_PINS_PATH_OVERRIDE: once_cell::sync::Lazy<std::sync::Mutex<Option<PathBuf>>> =
    once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

/// Pin severity tier (winget-style).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PinKind {
    /// Soft pin — skipped by routine upgrades, overridable by an explicit upgrade.
    Pinning,
    /// Hard pin — excluded from every upgrade until the pin is removed.
    Blocking,
    /// Range gate — upgrades allowed only within `gated_version_pattern`.
    Gating,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackagePin {
    /// Provider id; empty string means "any provider".
    #[serde(default)]
    pub provider: String,
    pub package: String,
    pub kind: PinKind,
    /// Wildcard version pattern, required when `kind == Gating` (e.g. "1.2.*").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gated_version_pattern: Option<String>,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IgnoredUpdate {
    /// Provider id; empty string means "any provider".
    #[serde(default)]
    pub provider: String,
    pub package: String,
    /// A specific version to skip, or "*" to ignore the whole package.
    pub ignored_version: String,
    pub created_at: String,
}

/// Outcome of evaluating a candidate update against the pin store.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PinDecision {
    /// No pin applies (or a soft pin was overridden by an explicit upgrade).
    Allowed,
    /// Blocking pin — never upgrade.
    BlockedHard,
    /// Pinning pin — skipped because the upgrade was not explicit.
    BlockedSoft,
    /// Gating pin and the candidate version is inside the allowed range.
    GatedAllowed,
    /// Gating pin and the candidate version is outside the allowed range.
    GatedBlocked,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PinStore {
    #[serde(default)]
    pub pins: Vec<PackagePin>,
    #[serde(default)]
    pub ignored: Vec<IgnoredUpdate>,
    /// Set once legacy `Settings.provider_settings.pinned_packages` entries
    /// have been migrated, so migration never runs twice.
    #[serde(default)]
    pub migrated_from_settings: bool,
}

pub type SharedPinStore = Arc<RwLock<PinStore>>;

fn now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339()
}

fn normalize_provider(provider: &str) -> String {
    normalize_node_provider_id(provider)
}

fn normalize_package(package: &str) -> String {
    normalize_node_package_name(package)
}

/// Validate a gating wildcard pattern: dot-separated segments, each either a
/// number or `*`/`x`/`X`. Segments after the first wildcard are redundant but
/// accepted. At least one segment must be present.
pub fn gating_pattern_is_valid(pattern: &str) -> bool {
    let pattern = pattern.trim();
    if pattern.is_empty() {
        return false;
    }
    pattern.split('.').all(|segment| {
        !segment.is_empty()
            && (segment == "*"
                || segment.eq_ignore_ascii_case("x")
                || segment.chars().all(|c| c.is_ascii_digit()))
    })
}

fn version_numeric_segments(version: &str) -> Vec<u64> {
    let trimmed = version
        .trim()
        .trim_start_matches('v')
        .trim_start_matches('V');
    // Strip prerelease/build metadata for range matching.
    let core = trimmed
        .split(['-', '+'])
        .next()
        .unwrap_or(trimmed);
    core.split('.')
        .map(|segment| segment.trim().parse::<u64>().unwrap_or(0))
        .collect()
}

/// Match a version against a gating wildcard pattern using prefix semantics:
/// `1.2.*` (and equivalently `1.2`) match every `1.2.x` release; a wildcard
/// segment matches that segment and everything after it.
pub fn gating_pattern_matches(pattern: &str, version: &str) -> bool {
    if !gating_pattern_is_valid(pattern) {
        return false;
    }
    let version_segments = version_numeric_segments(version);
    for (index, segment) in pattern.trim().split('.').enumerate() {
        if segment == "*" || segment.eq_ignore_ascii_case("x") {
            return true;
        }
        let expected: u64 = match segment.parse() {
            Ok(value) => value,
            Err(_) => return false,
        };
        let actual = version_segments.get(index).copied().unwrap_or(0);
        if actual != expected {
            return false;
        }
    }
    true
}

impl PinStore {
    fn pins_path() -> Option<PathBuf> {
        #[cfg(test)]
        if let Ok(guard) = TEST_PINS_PATH_OVERRIDE.lock() {
            if let Some(path) = guard.clone() {
                return Some(path);
            }
        }
        fs::get_cognia_dir().map(|dir| dir.join("state").join("pins.json"))
    }

    pub async fn load() -> CogniaResult<Self> {
        let path = Self::pins_path()
            .ok_or_else(|| CogniaError::Config("Could not determine pins path".into()))?;

        if !fs::exists(&path).await {
            return Ok(Self::default());
        }

        let content = fs::read_file_string(&path).await?;
        match serde_json::from_str::<PinStore>(&content) {
            Ok(store) => Ok(store),
            Err(parse_err) => {
                let timestamp = chrono::Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
                let backup = path.with_file_name(format!("pins.corrupt.{}.json", timestamp));
                if let Err(quarantine_err) = fs::move_file(&path, &backup).await {
                    log::warn!(
                        "Failed to quarantine malformed pin store at {:?}: {}",
                        path,
                        quarantine_err
                    );
                }
                log::warn!(
                    "Recovered from malformed pin store at {:?}: {}",
                    path,
                    parse_err
                );
                Ok(Self::default())
            }
        }
    }

    /// Load the pin store, migrating legacy settings pins
    /// (`provider_settings.pinned_packages`) to `Pinning` entries on the
    /// first run. The legacy map is left intact (dual-write window) so an
    /// app rollback still sees its pins.
    pub async fn load_or_migrate(settings: &Settings) -> CogniaResult<Self> {
        let mut store = Self::load().await?;
        if store.migrated_from_settings {
            return Ok(store);
        }

        for (scoped_key, version) in &settings.provider_settings.pinned_packages {
            let (provider, package) = match scoped_key.split_once(':') {
                Some((provider, package)) if !provider.is_empty() && !provider.contains('@') => {
                    (provider.to_string(), package.to_string())
                }
                _ => (String::new(), scoped_key.clone()),
            };

            if store.find_pin(&provider, &package).is_some() {
                continue;
            }

            store.pins.push(PackagePin {
                provider: normalize_provider(&provider),
                package: normalize_package(&package),
                kind: PinKind::Pinning,
                gated_version_pattern: None,
                created_at: now_rfc3339(),
                note: version
                    .as_ref()
                    .map(|v| format!("migrated from legacy pin (version {})", v)),
            });
        }

        store.migrated_from_settings = true;
        store.save().await?;
        Ok(store)
    }

    pub async fn save(&self) -> CogniaResult<()> {
        let path = Self::pins_path()
            .ok_or_else(|| CogniaError::Config("Could not determine pins path".into()))?;

        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).await?;
        }

        let content = serde_json::to_string_pretty(self)
            .map_err(|e| CogniaError::Config(format!("Failed to serialize pin store: {}", e)))?;
        fs::write_file_atomic(&path, content.as_bytes()).await?;
        Ok(())
    }

    /// Insert or replace the pin for `(provider, package)`.
    pub fn set_pin(&mut self, pin: PackagePin) {
        let provider = normalize_provider(&pin.provider);
        let package = normalize_package(&pin.package);
        self.pins
            .retain(|existing| !(existing.provider == provider && existing.package == package));
        self.pins.push(PackagePin {
            provider,
            package,
            ..pin
        });
    }

    /// Remove the pin for `(provider, package)`. With an empty provider,
    /// every pin for the package (any provider) is removed — mirroring the
    /// legacy unpin behavior. Returns true when something was removed.
    pub fn remove_pin(&mut self, provider: &str, package: &str) -> bool {
        let provider = normalize_provider(provider);
        let package = normalize_package(package);
        let before = self.pins.len();
        if provider.is_empty() {
            self.pins.retain(|pin| pin.package != package);
        } else {
            self.pins
                .retain(|pin| !(pin.provider == provider && pin.package == package));
        }
        self.pins.len() != before
    }

    /// Find the most specific pin for `(provider, package)`:
    /// provider-qualified entries win over any-provider entries.
    pub fn find_pin(&self, provider: &str, package: &str) -> Option<&PackagePin> {
        let provider = normalize_provider(provider);
        let package = normalize_package(package);

        let mut any_provider_match = None;
        for pin in &self.pins {
            if pin.package != package {
                continue;
            }
            if !pin.provider.is_empty() && pin.provider == provider {
                return Some(pin);
            }
            if pin.provider.is_empty() {
                any_provider_match = Some(pin);
            }
        }
        any_provider_match
    }

    pub fn add_ignored(&mut self, provider: &str, package: &str, ignored_version: &str) {
        let provider = normalize_provider(provider);
        let package = normalize_package(package);
        let ignored_version = ignored_version.trim().to_string();

        let exists = self.ignored.iter().any(|entry| {
            entry.provider == provider
                && entry.package == package
                && entry.ignored_version == ignored_version
        });
        if exists {
            return;
        }

        self.ignored.push(IgnoredUpdate {
            provider,
            package,
            ignored_version,
            created_at: now_rfc3339(),
        });
    }

    /// Remove one ignore entry. With `ignored_version = None`, every ignore
    /// entry for the package is removed. Returns true when something was removed.
    pub fn remove_ignored(
        &mut self,
        provider: &str,
        package: &str,
        ignored_version: Option<&str>,
    ) -> bool {
        let provider = normalize_provider(provider);
        let package = normalize_package(package);
        let before = self.ignored.len();
        self.ignored.retain(|entry| {
            if entry.package != package {
                return true;
            }
            if !provider.is_empty() && entry.provider != provider {
                return true;
            }
            match ignored_version {
                Some(version) => entry.ignored_version != version.trim(),
                None => false,
            }
        });
        self.ignored.len() != before
    }

    /// Whether an update to `candidate_version` should be suppressed by the
    /// ignore list ("*" suppresses every version of the package).
    pub fn is_update_ignored(&self, provider: &str, package: &str, candidate_version: &str) -> bool {
        let provider = normalize_provider(provider);
        let package = normalize_package(package);
        let candidate = candidate_version.trim();

        self.ignored.iter().any(|entry| {
            if entry.package != package {
                return false;
            }
            if !entry.provider.is_empty() && entry.provider != provider {
                return false;
            }
            entry.ignored_version == "*" || entry.ignored_version == candidate
        })
    }

    /// Evaluate a candidate update against the pin tiers.
    ///
    /// Precedence: Blocking > Gating > Pinning. `explicit_upgrade` only
    /// overrides the soft `Pinning` tier (winget `--include-pinned` semantics).
    pub fn evaluate_update(
        &self,
        provider: &str,
        package: &str,
        candidate_version: &str,
        explicit_upgrade: bool,
    ) -> PinDecision {
        let Some(pin) = self.find_pin(provider, package) else {
            return PinDecision::Allowed;
        };

        match pin.kind {
            PinKind::Blocking => PinDecision::BlockedHard,
            PinKind::Gating => {
                let pattern = pin.gated_version_pattern.as_deref().unwrap_or("*");
                if gating_pattern_matches(pattern, candidate_version) {
                    PinDecision::GatedAllowed
                } else {
                    PinDecision::GatedBlocked
                }
            }
            PinKind::Pinning => {
                if explicit_upgrade {
                    PinDecision::Allowed
                } else {
                    PinDecision::BlockedSoft
                }
            }
        }
    }

    /// For a gated package, the highest candidate version inside the allowed
    /// range that is newer than `current_version`. Returns None for
    /// non-gating pins or when nothing in range improves on current.
    pub fn effective_latest_allowed(
        &self,
        provider: &str,
        package: &str,
        current_version: &str,
        candidates: &[String],
    ) -> Option<String> {
        let pin = self.find_pin(provider, package)?;
        if pin.kind != PinKind::Gating {
            return None;
        }
        let pattern = pin.gated_version_pattern.as_deref().unwrap_or("*");
        let current = current_version.parse::<Version>().ok();

        candidates
            .iter()
            .filter(|candidate| gating_pattern_matches(pattern, candidate))
            .filter_map(|candidate| {
                candidate
                    .parse::<Version>()
                    .ok()
                    .map(|parsed| (candidate, parsed))
            })
            .filter(|(_, parsed)| match &current {
                Some(current) => parsed > current,
                None => true,
            })
            .max_by(|a, b| a.1.cmp(&b.1))
            .map(|(candidate, _)| candidate.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pin(provider: &str, package: &str, kind: PinKind, pattern: Option<&str>) -> PackagePin {
        PackagePin {
            provider: provider.to_string(),
            package: package.to_string(),
            kind,
            gated_version_pattern: pattern.map(str::to_string),
            created_at: now_rfc3339(),
            note: None,
        }
    }

    #[test]
    fn gating_pattern_validation() {
        assert!(gating_pattern_is_valid("1.2.*"));
        assert!(gating_pattern_is_valid("1.*"));
        assert!(gating_pattern_is_valid("1.2.3"));
        assert!(gating_pattern_is_valid("1"));
        assert!(gating_pattern_is_valid("1.x"));
        assert!(!gating_pattern_is_valid(""));
        assert!(!gating_pattern_is_valid("1..2"));
        assert!(!gating_pattern_is_valid("a.b"));
        assert!(!gating_pattern_is_valid("1.2-beta"));
    }

    #[test]
    fn gating_pattern_matching_uses_prefix_semantics() {
        assert!(gating_pattern_matches("1.2.*", "1.2.9"));
        assert!(gating_pattern_matches("1.2.*", "v1.2.0"));
        assert!(!gating_pattern_matches("1.2.*", "1.3.0"));
        assert!(!gating_pattern_matches("1.2.*", "2.0.0"));
        assert!(gating_pattern_matches("1.*", "1.99.0"));
        assert!(!gating_pattern_matches("1.*", "2.0.0"));
        // Bare prefix behaves like trailing wildcard
        assert!(gating_pattern_matches("1.2", "1.2.7"));
        // Exact pattern
        assert!(gating_pattern_matches("1.2.3", "1.2.3"));
        assert!(!gating_pattern_matches("1.2.3", "1.2.4"));
        // Prerelease metadata is stripped before matching
        assert!(gating_pattern_matches("1.2.*", "1.2.5-beta.1"));
    }

    #[test]
    fn evaluate_update_precedence_and_explicit_override() {
        let mut store = PinStore::default();
        store.set_pin(pin("npm", "blocked-pkg", PinKind::Blocking, None));
        store.set_pin(pin("npm", "soft-pkg", PinKind::Pinning, None));
        store.set_pin(pin("npm", "gated-pkg", PinKind::Gating, Some("1.2.*")));

        assert_eq!(
            store.evaluate_update("npm", "blocked-pkg", "9.9.9", true),
            PinDecision::BlockedHard,
            "blocking pins are not overridable even by explicit upgrades"
        );
        assert_eq!(
            store.evaluate_update("npm", "soft-pkg", "2.0.0", false),
            PinDecision::BlockedSoft
        );
        assert_eq!(
            store.evaluate_update("npm", "soft-pkg", "2.0.0", true),
            PinDecision::Allowed,
            "explicit upgrades override soft pins"
        );
        assert_eq!(
            store.evaluate_update("npm", "gated-pkg", "1.2.9", false),
            PinDecision::GatedAllowed
        );
        assert_eq!(
            store.evaluate_update("npm", "gated-pkg", "1.3.0", false),
            PinDecision::GatedBlocked
        );
        assert_eq!(
            store.evaluate_update("npm", "unpinned", "1.0.0", false),
            PinDecision::Allowed
        );
    }

    #[test]
    fn find_pin_prefers_provider_qualified_entries() {
        let mut store = PinStore::default();
        store.set_pin(pin("", "tool", PinKind::Pinning, None));
        store.set_pin(pin("npm", "tool", PinKind::Blocking, None));

        let found = store.find_pin("npm", "tool").unwrap();
        assert_eq!(found.kind, PinKind::Blocking);

        let fallback = store.find_pin("pip", "tool").unwrap();
        assert_eq!(fallback.kind, PinKind::Pinning);
    }

    #[test]
    fn set_pin_replaces_existing_entry_and_normalizes_keys() {
        let mut store = PinStore::default();
        store.set_pin(pin("NPM", "  @Types/Node ", PinKind::Pinning, None));
        store.set_pin(pin("npm", "@types/node", PinKind::Blocking, None));

        assert_eq!(store.pins.len(), 1);
        assert_eq!(store.pins[0].kind, PinKind::Blocking);
        assert_eq!(store.pins[0].provider, "npm");
        assert_eq!(store.pins[0].package, "@types/node");
    }

    #[test]
    fn remove_pin_with_empty_provider_clears_all_entries_for_package() {
        let mut store = PinStore::default();
        store.set_pin(pin("npm", "tool", PinKind::Pinning, None));
        store.set_pin(pin("", "tool", PinKind::Pinning, None));

        assert!(store.remove_pin("", "tool"));
        assert!(store.pins.is_empty());
        assert!(!store.remove_pin("", "tool"));
    }

    #[test]
    fn ignored_updates_version_vs_whole_package() {
        let mut store = PinStore::default();
        store.add_ignored("npm", "left-pad", "2.0.0");
        store.add_ignored("", "moment", "*");

        // Specific version ignored; the next release still surfaces.
        assert!(store.is_update_ignored("npm", "left-pad", "2.0.0"));
        assert!(!store.is_update_ignored("npm", "left-pad", "2.0.1"));
        // Whole-package ignore matches everything, any provider.
        assert!(store.is_update_ignored("npm", "moment", "3.0.0"));
        assert!(store.is_update_ignored("pip", "moment", "1.0.0"));
        // Duplicate adds are de-duplicated.
        store.add_ignored("npm", "left-pad", "2.0.0");
        assert_eq!(store.ignored.len(), 2);
    }

    #[test]
    fn remove_ignored_supports_specific_and_all() {
        let mut store = PinStore::default();
        store.add_ignored("npm", "tool", "1.0.0");
        store.add_ignored("npm", "tool", "2.0.0");

        assert!(store.remove_ignored("npm", "tool", Some("1.0.0")));
        assert_eq!(store.ignored.len(), 1);
        assert!(store.remove_ignored("npm", "tool", None));
        assert!(store.ignored.is_empty());
    }

    #[test]
    fn effective_latest_allowed_picks_max_in_range_newer_than_current() {
        let mut store = PinStore::default();
        store.set_pin(pin("npm", "gated", PinKind::Gating, Some("1.2.*")));

        let candidates = vec![
            "1.3.0".to_string(),
            "1.2.9".to_string(),
            "1.2.5".to_string(),
            "1.2.3".to_string(),
        ];
        assert_eq!(
            store.effective_latest_allowed("npm", "gated", "1.2.3", &candidates),
            Some("1.2.9".to_string())
        );
        // Already at the range maximum -> nothing newer in range
        assert_eq!(
            store.effective_latest_allowed("npm", "gated", "1.2.9", &candidates),
            None
        );
        // Non-gating pins have no effective range
        store.set_pin(pin("npm", "gated", PinKind::Blocking, None));
        assert_eq!(
            store.effective_latest_allowed("npm", "gated", "1.0.0", &candidates),
            None
        );
    }

    #[test]
    fn pin_kind_serializes_snake_case() {
        assert_eq!(
            serde_json::to_string(&PinKind::Pinning).unwrap(),
            "\"pinning\""
        );
        assert_eq!(
            serde_json::to_string(&PinKind::Blocking).unwrap(),
            "\"blocking\""
        );
        assert_eq!(
            serde_json::to_string(&PinKind::Gating).unwrap(),
            "\"gating\""
        );
    }

    #[tokio::test]
    async fn persistence_roundtrip_and_migration() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("pins.json");
        {
            let mut guard = TEST_PINS_PATH_OVERRIDE.lock().unwrap();
            *guard = Some(path.clone());
        }

        // First load with legacy settings pins -> migration
        let mut settings = Settings::default();
        settings
            .provider_settings
            .pinned_packages
            .insert("npm:typescript".to_string(), Some("5.0.0".to_string()));
        settings
            .provider_settings
            .pinned_packages
            .insert("lodash".to_string(), None);

        let store = PinStore::load_or_migrate(&settings).await.unwrap();
        assert!(store.migrated_from_settings);
        assert_eq!(store.pins.len(), 2);

        let ts_pin = store.find_pin("npm", "typescript").unwrap();
        assert_eq!(ts_pin.kind, PinKind::Pinning);
        assert!(ts_pin.note.as_deref().unwrap_or("").contains("5.0.0"));

        let bare_pin = store.find_pin("", "lodash").unwrap();
        assert_eq!(bare_pin.provider, "");

        // Reload: migration must not duplicate entries.
        let reloaded = PinStore::load_or_migrate(&settings).await.unwrap();
        assert_eq!(reloaded.pins.len(), 2);

        // Roundtrip with new entries
        let mut mutated = reloaded;
        mutated.set_pin(pin("pip", "requests", PinKind::Gating, Some("2.31.*")));
        mutated.add_ignored("npm", "moment", "*");
        mutated.save().await.unwrap();

        let persisted = PinStore::load().await.unwrap();
        assert_eq!(persisted.pins.len(), 3);
        assert_eq!(persisted.ignored.len(), 1);

        {
            let mut guard = TEST_PINS_PATH_OVERRIDE.lock().unwrap();
            *guard = None;
        }
    }
}
