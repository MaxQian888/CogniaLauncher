//! Pin-aware outdated computation (mise `outdated` / `upgrade` / `--bump` semantics).
//!
//! Unlike `check_env_updates` (which only compares the active version against
//! the absolute latest), this module resolves the *pinned spec* and reports:
//!
//! - `current_resolved`: what the pin resolves to among INSTALLED versions
//!   (i.e. what is actually used right now; `None` means the pin is missing)
//! - `newest_matching`: newest AVAILABLE version satisfying the pin precision
//!   (mise `upgrade` target — `"20"` stays within 20.x)
//! - `absolute_latest`: newest stable available overall (mise `--bump` target)
//!
//! The computation is pure: callers fetch installed/available lists through
//! their own (cached) paths and pass them in.

use super::environment::DetectedEnvironment;
use super::version_resolve::{apply_alias, cmp_version_strings, resolve_spec};
use crate::provider::VersionInfo;
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutdatedReport {
    pub env_type: String,
    pub provider_id: String,
    /// Raw pinned spec as found by detection (may be fuzzy: `20`, `^18`, `lts`).
    pub pinned_spec: Option<String>,
    /// Concrete source label (e.g. `.nvmrc`, `package.json (engines.node)`).
    pub pin_source: Option<String>,
    pub pin_source_path: Option<String>,
    /// Stable source category: `local`, `manifest`, `global`, `session`.
    pub pin_source_type: Option<String>,
    /// What the pin resolves to among installed versions (None = missing).
    pub current_resolved: Option<String>,
    /// Newest available version within the pin precision (mise `upgrade`).
    pub newest_matching: Option<String>,
    /// Newest stable available overall (mise `upgrade --bump`).
    pub absolute_latest: Option<String>,
    pub is_outdated_matching: bool,
    pub is_outdated_bump: bool,
}

/// Compute the outdated report for one environment.
///
/// `pinned` comes from `detect_version_with_sources` (project pin or global
/// fallback). `installed_versions` are the provider's installed version
/// strings; `available_versions` the provider-native available list.
pub fn compute_outdated(
    logical_env_type: &str,
    provider_id: &str,
    pinned: Option<&DetectedEnvironment>,
    installed_versions: &[String],
    available_versions: &[VersionInfo],
    aliases: &HashMap<String, HashMap<String, String>>,
) -> OutdatedReport {
    let pinned_spec = pinned.map(|d| d.version.clone());

    // Resolve the pin against what is actually installed -> current in use.
    let installed_infos: Vec<VersionInfo> = installed_versions
        .iter()
        .map(|v| VersionInfo {
            version: v.clone(),
            release_date: None,
            deprecated: false,
            yanked: false,
        })
        .collect();

    let current_resolved = pinned_spec.as_deref().and_then(|spec| {
        // A pin may itself be a user-defined alias (e.g. `.nvmrc` = `my-lts`).
        let spec = apply_alias(logical_env_type, spec, aliases);
        let resolved = resolve_spec(logical_env_type, &spec, &installed_infos, true);
        resolved.version
    });

    // Resolve the same pin against the available list -> upgrade target.
    let newest_matching = pinned_spec.as_deref().and_then(|spec| {
        let spec = apply_alias(logical_env_type, spec, aliases);
        let resolved = resolve_spec(logical_env_type, &spec, available_versions, false);
        resolved.version
    });

    // Absolute latest stable -> bump target.
    let absolute_latest = {
        let resolved = resolve_spec(logical_env_type, "latest", available_versions, false);
        resolved.version
    };

    let is_outdated_matching = is_newer(newest_matching.as_deref(), current_resolved.as_deref());
    let is_outdated_bump = is_newer(absolute_latest.as_deref(), current_resolved.as_deref());

    OutdatedReport {
        env_type: logical_env_type.to_string(),
        provider_id: provider_id.to_string(),
        pinned_spec,
        pin_source: pinned.map(|d| d.source.clone()),
        pin_source_path: pinned.and_then(|d| {
            d.source_path
                .as_ref()
                .map(|p| p.to_string_lossy().to_string())
        }),
        pin_source_type: pinned.map(|d| d.source_type.clone()),
        current_resolved,
        newest_matching,
        absolute_latest,
        is_outdated_matching,
        is_outdated_bump,
    }
}

/// `target` is strictly newer than `current`. A missing current with an
/// existing target counts as outdated (the pin needs an install).
fn is_newer(target: Option<&str>, current: Option<&str>) -> bool {
    match (target, current) {
        (Some(t), Some(c)) => cmp_version_strings(t, c) == Ordering::Greater,
        (Some(_), None) => true,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn version(v: &str) -> VersionInfo {
        VersionInfo {
            version: v.to_string(),
            release_date: None,
            deprecated: false,
            yanked: false,
        }
    }

    fn detected(spec: &str, source: &str, source_type: &str) -> DetectedEnvironment {
        DetectedEnvironment {
            env_type: "node".to_string(),
            version: spec.to_string(),
            source: source.to_string(),
            source_path: Some(PathBuf::from("D:\\proj")),
            source_type: source_type.to_string(),
            candidates: Vec::new(),
        }
    }

    fn available() -> Vec<VersionInfo> {
        vec![
            version("22.2.0"),
            version("20.12.2"),
            version("20.11.1"),
            version("18.19.0"),
        ]
    }

    fn no_aliases() -> HashMap<String, HashMap<String, String>> {
        HashMap::new()
    }

    #[test]
    fn fuzzy_pin_respects_precision_for_upgrade() {
        // Pin "20", installed 20.11.1 -> upgrade target stays in 20.x (20.12.2),
        // bump target is 22.2.0.
        let pin = detected("20", ".nvmrc", "local");
        let report = compute_outdated(
            "node",
            "fnm",
            Some(&pin),
            &["20.11.1".to_string()],
            &available(),
            &no_aliases(),
        );
        assert_eq!(report.pinned_spec.as_deref(), Some("20"));
        assert_eq!(report.current_resolved.as_deref(), Some("20.11.1"));
        assert_eq!(report.newest_matching.as_deref(), Some("20.12.2"));
        assert_eq!(report.absolute_latest.as_deref(), Some("22.2.0"));
        assert!(report.is_outdated_matching);
        assert!(report.is_outdated_bump);
    }

    #[test]
    fn exact_pin_has_no_matching_upgrade() {
        let pin = detected("20.12.2", ".nvmrc", "local");
        let report = compute_outdated(
            "node",
            "fnm",
            Some(&pin),
            &["20.12.2".to_string()],
            &available(),
            &no_aliases(),
        );
        assert_eq!(report.current_resolved.as_deref(), Some("20.12.2"));
        // Exact spec resolves to itself among available -> not outdated within precision.
        assert_eq!(report.newest_matching.as_deref(), Some("20.12.2"));
        assert!(!report.is_outdated_matching);
        // But bump still points at the absolute latest.
        assert!(report.is_outdated_bump);
        assert_eq!(report.absolute_latest.as_deref(), Some("22.2.0"));
    }

    #[test]
    fn constraint_pin_uses_select_best() {
        let pin = detected("^18", "package.json (engines.node)", "manifest");
        let report = compute_outdated(
            "node",
            "fnm",
            Some(&pin),
            &["18.19.0".to_string()],
            &available(),
            &no_aliases(),
        );
        assert_eq!(report.current_resolved.as_deref(), Some("18.19.0"));
        assert_eq!(report.newest_matching.as_deref(), Some("18.19.0"));
        assert!(!report.is_outdated_matching);
        assert!(report.is_outdated_bump);
    }

    #[test]
    fn missing_install_counts_as_outdated() {
        // Pin "20" but nothing installed -> upgrade needed.
        let pin = detected("20", ".nvmrc", "local");
        let report = compute_outdated("node", "fnm", Some(&pin), &[], &available(), &no_aliases());
        assert_eq!(report.current_resolved, None);
        assert_eq!(report.newest_matching.as_deref(), Some("20.12.2"));
        assert!(report.is_outdated_matching);
        assert!(report.is_outdated_bump);
    }

    #[test]
    fn no_pin_reports_only_absolute_latest() {
        let report =
            compute_outdated("node", "fnm", None, &["20.11.1".to_string()], &available(), &no_aliases());
        assert_eq!(report.pinned_spec, None);
        assert_eq!(report.pin_source, None);
        assert_eq!(report.current_resolved, None);
        assert_eq!(report.newest_matching, None);
        assert_eq!(report.absolute_latest.as_deref(), Some("22.2.0"));
        assert!(!report.is_outdated_matching);
        // Without a pin there is no "current" to compare; bump stays true
        // only when a current exists -> here current is None, target Some -> true.
        assert!(report.is_outdated_bump);
    }

    #[test]
    fn global_fallback_source_is_reported() {
        let mut pin = detected("20.11.1", "global", "global");
        pin.source_path = None;
        let report = compute_outdated(
            "node",
            "fnm",
            Some(&pin),
            &["20.11.1".to_string()],
            &available(),
            &no_aliases(),
        );
        assert_eq!(report.pin_source_type.as_deref(), Some("global"));
        assert_eq!(report.pin_source_path, None);
        assert_eq!(report.current_resolved.as_deref(), Some("20.11.1"));
    }

    #[test]
    fn alias_pin_floats_with_latest() {
        let pin = detected("lts", ".nvmrc", "local");
        let report = compute_outdated(
            "node",
            "fnm",
            Some(&pin),
            &["20.12.2".to_string()],
            &available(),
            &no_aliases(),
        );
        // lts among available -> newest even major = 22.2.0
        assert_eq!(report.newest_matching.as_deref(), Some("22.2.0"));
        assert_eq!(report.current_resolved.as_deref(), Some("20.12.2"));
        assert!(report.is_outdated_matching);
    }

    #[test]
    fn non_semver_versions_fall_back_gracefully() {
        let avail = vec![version("stable"), version("nightly")];
        let pin = detected("stable", "rust-toolchain", "local");
        let report = compute_outdated(
            "rust",
            "rustup",
            Some(&pin),
            &["stable".to_string()],
            &avail,
            &no_aliases(),
        );
        // "stable" alias resolves among non-semver lists without panicking.
        assert!(report.current_resolved.is_some());
        assert!(!report.is_outdated_matching);
    }

    #[test]
    fn user_alias_pin_resolves_via_alias_table() {
        // A pin of a user-defined alias (`my-lts`) resolves through the table
        // to `20`, then within the 20.x line.
        let pin = detected("my-lts", ".nvmrc", "local");
        let mut aliases: HashMap<String, HashMap<String, String>> = HashMap::new();
        aliases.insert(
            "node".to_string(),
            HashMap::from([("my-lts".to_string(), "20".to_string())]),
        );
        let report = compute_outdated(
            "node",
            "fnm",
            Some(&pin),
            &["20.11.1".to_string()],
            &available(),
            &aliases,
        );
        assert_eq!(report.current_resolved.as_deref(), Some("20.11.1"));
        assert_eq!(report.newest_matching.as_deref(), Some("20.12.2"));
    }
}
