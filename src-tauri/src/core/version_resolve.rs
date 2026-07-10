//! Version spec resolution engine.
//!
//! Resolves user-facing version specs against a provider's available version
//! list. Supported spec forms (resolution order, first match wins):
//!
//! 1. Aliases: `latest` / `newest` / `current`, `stable`, `lts`
//! 2. Named LTS (node only): `lts-iron`, `lts/hydrogen`
//! 3. Exact: normalized equality against the available list
//! 4. Fuzzy prefix: `20` -> newest `20.x.x`, `3.12` -> newest `3.12.x`
//!    (segment-wise integer comparison, so `2` does NOT match `20.x`)
//! 5. Semver constraints: `^18`, `~16`, `>=1.70`, `1.x`, `>=1 <2`, `18 || 20`
//!    (reuses `resolver::VersionConstraint`)
//!
//! Prereleases are excluded unless `allow_prerelease` is set or the spec
//! itself names a prerelease exactly (mise semantics).

use crate::provider::VersionInfo;
use crate::resolver::{Version as ResolverVersion, VersionConstraint};
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;

/// Maximum number of alternative candidates reported back to the caller.
const MAX_CANDIDATES: usize = 10;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ResolveKind {
    Alias,
    NamedLts,
    Exact,
    Prefix,
    Constraint,
    Invalid,
}

/// Result of resolving a version spec against an available-version list.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedVersion {
    /// Raw user input, untouched.
    pub input: String,
    pub kind: ResolveKind,
    /// Resolved provider-native version string, when satisfiable.
    pub version: Option<String>,
    /// Other matching versions (newest first), capped at `MAX_CANDIDATES`.
    pub candidates: Vec<String>,
    pub is_prerelease: bool,
    pub satisfiable: bool,
    pub message: Option<String>,
}

impl ResolvedVersion {
    fn unsatisfiable(input: &str, kind: ResolveKind, message: String) -> Self {
        Self {
            input: input.to_string(),
            kind,
            version: None,
            candidates: Vec::new(),
            is_prerelease: false,
            satisfiable: false,
            message: Some(message),
        }
    }

    fn resolved(input: &str, kind: ResolveKind, version: &str, candidates: Vec<String>) -> Self {
        Self {
            input: input.to_string(),
            kind,
            version: Some(version.to_string()),
            candidates,
            is_prerelease: is_prerelease_version(version),
            satisfiable: true,
            message: None,
        }
    }
}

/// Node.js LTS codename -> major version. Unknown codenames are an error,
/// never a guess.
const NODE_LTS_CODENAMES: &[(&str, u64)] = &[
    ("argon", 4),
    ("boron", 6),
    ("carbon", 8),
    ("dubnium", 10),
    ("erbium", 12),
    ("fermium", 14),
    ("gallium", 16),
    ("hydrogen", 18),
    ("iron", 20),
    ("jod", 22),
    ("krypton", 24),
];

/// Normalize a raw version token: trim, lowercase, strip a leading `v`/`V`
/// and a Go-style `go` prefix (`go1.22.1` -> `1.22.1`).
pub(crate) fn normalize_token(raw: &str) -> String {
    let mut normalized = raw.trim().to_ascii_lowercase();
    if let Some(stripped) = normalized.strip_prefix('v') {
        normalized = stripped.to_string();
    }
    if normalized.starts_with("go")
        && normalized[2..]
            .chars()
            .next()
            .is_some_and(|c| c.is_ascii_digit())
    {
        normalized = normalized[2..].to_string();
    }
    normalized
}

/// Whether a version string denotes a prerelease (alpha/beta/rc/etc).
pub(crate) fn is_prerelease_version(version: &str) -> bool {
    let normalized = normalize_token(version);
    if let Ok(parsed) = normalized.parse::<ResolverVersion>() {
        if parsed.is_prerelease() {
            return true;
        }
    }
    const TAGS: &[&str] = &[
        "alpha", "beta", "rc", "dev", "preview", "nightly", "canary", "snapshot", "pre",
    ];
    TAGS.iter().any(|tag| {
        normalized
            .split(['-', '.', '_', '+'])
            .any(|segment| segment.starts_with(tag) || segment == *tag)
    })
}

/// Compare two version strings, preferring proper semver ordering and falling
/// back to segment-wise numeric comparison for non-semver strings.
pub(crate) fn cmp_version_strings(a: &str, b: &str) -> Ordering {
    let na = normalize_token(a);
    let nb = normalize_token(b);
    if let (Ok(va), Ok(vb)) = (na.parse::<ResolverVersion>(), nb.parse::<ResolverVersion>()) {
        return va.cmp(&vb);
    }
    let parse =
        |s: &str| -> Vec<u64> { s.split('.').filter_map(|p| p.parse::<u64>().ok()).collect() };
    let pa = parse(&na);
    let pb = parse(&nb);
    let len = pa.len().max(pb.len());
    for i in 0..len {
        let av = pa.get(i).copied().unwrap_or(0);
        let bv = pb.get(i).copied().unwrap_or(0);
        match av.cmp(&bv) {
            Ordering::Equal => {}
            ord => return ord,
        }
    }
    na.cmp(&nb)
}

/// Leading numeric dot-segments of a normalized version string.
/// `"20.11.1"` -> `[20, 11, 1]`; `"1.22rc1"` -> `[1]` (stops at first
/// non-numeric segment).
fn numeric_segments(normalized: &str) -> Vec<u64> {
    let mut segments = Vec::new();
    for part in normalized.split('.') {
        // Stop at prerelease/build separators within a segment.
        let numeric: String = part.chars().take_while(|c| c.is_ascii_digit()).collect();
        if numeric.is_empty() || numeric.len() != part.len() {
            // Partial segment (e.g. `22rc1`): a strict prefix spec must not
            // match into it, so stop collecting here.
            break;
        }
        match numeric.parse::<u64>() {
            Ok(n) => segments.push(n),
            Err(_) => break,
        }
    }
    segments
}

/// Whether `spec_segments` is a segment-wise prefix of `version_segments`.
fn segments_prefix_match(spec_segments: &[u64], version_segments: &[u64]) -> bool {
    if spec_segments.is_empty() || spec_segments.len() > version_segments.len() {
        return false;
    }
    spec_segments
        .iter()
        .zip(version_segments.iter())
        .all(|(a, b)| a == b)
}

/// Whether a spec is purely numeric dot-segments (fuzzy prefix candidate).
fn parse_prefix_spec(spec: &str) -> Option<Vec<u64>> {
    let normalized = normalize_token(spec);
    if normalized.is_empty() {
        return None;
    }
    let mut segments = Vec::new();
    for part in normalized.split('.') {
        if part.is_empty() || !part.chars().all(|c| c.is_ascii_digit()) {
            return None;
        }
        segments.push(part.parse::<u64>().ok()?);
    }
    Some(segments)
}

/// Rewrite bare numeric partial-version tokens inside a compound constraint
/// to wildcard form so they keep fuzzy-prefix semantics: `18 || 20` becomes
/// `18.x || 20.x`. Tokens with operators or 3+ segments are left untouched.
fn preprocess_constraint_spec(spec: &str) -> String {
    let rewrite_token = |token: &str| -> String {
        match parse_prefix_spec(token) {
            Some(segments) if segments.len() < 3 => format!("{}.x", normalize_token(token)),
            _ => token.to_string(),
        }
    };
    spec.split("||")
        .map(|or_part| {
            or_part
                .split_whitespace()
                .map(rewrite_token)
                .collect::<Vec<_>>()
                .join(" ")
        })
        .collect::<Vec<_>>()
        .join(" || ")
}

/// Whether a spec contains constraint syntax (operators, wildcards, ranges).
fn looks_like_constraint(spec: &str) -> bool {
    if spec.contains("||")
        || spec.contains(' ')
        || spec.starts_with('^')
        || spec.starts_with('~')
        || spec.starts_with('>')
        || spec.starts_with('<')
        || spec.starts_with('=')
        || spec == "*"
    {
        return true;
    }
    // Wildcard segments: `1.x`, `1.2.X`, `1.*`
    spec.split('.')
        .any(|segment| matches!(segment, "x" | "X" | "*"))
}

fn is_node_lts_major(version: &str) -> bool {
    let normalized = normalize_token(version);
    normalized
        .split('.')
        .next()
        .and_then(|m| m.parse::<u64>().ok())
        .map(|num| num >= 4 && num % 2 == 0)
        .unwrap_or(false)
}

/// Resolve a version spec against the available version list.
///
/// `versions` is the provider-native available list (any order); results are
/// chosen by version ordering, not list position. `logical_env_type` only
/// affects language-specific aliases (node LTS semantics).
/// Translate a bare user-defined alias to its underlying version spec (one
/// level). `aliases` is the merged `env_type -> (alias -> spec)` table (project
/// entries already layered over global). Returns `spec` unchanged when it is not
/// a known alias for `logical_env_type`, so callers can always `apply_alias`
/// then `resolve_spec`. Built-in aliases (`latest`, `lts`, …) are handled by
/// `resolve_spec` itself and are not overridden here.
pub fn apply_alias(
    logical_env_type: &str,
    spec: &str,
    aliases: &std::collections::HashMap<String, std::collections::HashMap<String, String>>,
) -> String {
    let trimmed = spec.trim();
    aliases
        .get(logical_env_type)
        .and_then(|table| table.get(trimmed))
        .cloned()
        .unwrap_or_else(|| spec.to_string())
}

pub fn resolve_spec(
    logical_env_type: &str,
    spec: &str,
    versions: &[VersionInfo],
    allow_prerelease: bool,
) -> ResolvedVersion {
    let trimmed = spec.trim();
    if trimmed.is_empty() {
        return ResolvedVersion::unsatisfiable(
            spec,
            ResolveKind::Invalid,
            "Version spec is empty".to_string(),
        );
    }

    let lower = trimmed.to_ascii_lowercase();

    // Stable candidates: not deprecated/yanked, and not prerelease unless allowed.
    let stable: Vec<&VersionInfo> = versions
        .iter()
        .filter(|v| !v.deprecated && !v.yanked)
        .filter(|v| allow_prerelease || !is_prerelease_version(&v.version))
        .collect();

    // 1. Aliases
    match lower.as_str() {
        "latest" | "newest" | "current" | "stable" => {
            return match newest(&stable) {
                Some(version) => ResolvedVersion::resolved(
                    spec,
                    ResolveKind::Alias,
                    version,
                    collect_candidates(&stable, |_| true),
                ),
                None => ResolvedVersion::unsatisfiable(
                    spec,
                    ResolveKind::Alias,
                    "No stable version available".to_string(),
                ),
            };
        }
        "lts" => {
            let matches_lts: Box<dyn Fn(&str) -> bool> = if logical_env_type == "node" {
                Box::new(is_node_lts_major)
            } else {
                Box::new(|_| true)
            };
            let lts_versions: Vec<&VersionInfo> = stable
                .iter()
                .copied()
                .filter(|v| matches_lts(&v.version))
                .collect();
            return match newest(&lts_versions) {
                Some(version) => ResolvedVersion::resolved(
                    spec,
                    ResolveKind::Alias,
                    version,
                    collect_candidates(&lts_versions, |_| true),
                ),
                None => ResolvedVersion::unsatisfiable(
                    spec,
                    ResolveKind::Alias,
                    "No LTS version available".to_string(),
                ),
            };
        }
        _ => {}
    }

    // 2. Named LTS (node): `lts-iron`, `lts/hydrogen`
    if let Some(codename) = lower
        .strip_prefix("lts-")
        .or_else(|| lower.strip_prefix("lts/"))
    {
        if logical_env_type != "node" {
            return ResolvedVersion::unsatisfiable(
                spec,
                ResolveKind::NamedLts,
                format!(
                    "Named LTS versions are not supported for '{}'",
                    logical_env_type
                ),
            );
        }
        let Some((_, major)) = NODE_LTS_CODENAMES
            .iter()
            .find(|(name, _)| *name == codename)
        else {
            return ResolvedVersion::unsatisfiable(
                spec,
                ResolveKind::NamedLts,
                format!("Unknown Node.js LTS codename '{}'", codename),
            );
        };
        let matching: Vec<&VersionInfo> = stable
            .iter()
            .copied()
            .filter(|v| {
                numeric_segments(&normalize_token(&v.version))
                    .first()
                    .is_some_and(|m| m == major)
            })
            .collect();
        return match newest(&matching) {
            Some(version) => ResolvedVersion::resolved(
                spec,
                ResolveKind::NamedLts,
                version,
                collect_candidates(&matching, |_| true),
            ),
            None => ResolvedVersion::unsatisfiable(
                spec,
                ResolveKind::NamedLts,
                format!("No version available for LTS '{}'", codename),
            ),
        };
    }

    // 3. Exact normalized match (checked against ALL versions: exact specs may
    // legitimately name prereleases or yanked versions).
    let normalized_spec = normalize_token(trimmed);
    if let Some(exact) = versions
        .iter()
        .find(|v| normalize_token(&v.version) == normalized_spec)
    {
        return ResolvedVersion::resolved(spec, ResolveKind::Exact, &exact.version, Vec::new());
    }

    // 4. Fuzzy numeric prefix: `20` -> newest 20.x, `3.12` -> newest 3.12.x
    if !looks_like_constraint(trimmed) {
        if let Some(spec_segments) = parse_prefix_spec(trimmed) {
            let matching: Vec<&VersionInfo> = stable
                .iter()
                .copied()
                .filter(|v| {
                    let version_segments = numeric_segments(&normalize_token(&v.version));
                    segments_prefix_match(&spec_segments, &version_segments)
                })
                .collect();
            return match newest(&matching) {
                Some(version) => ResolvedVersion::resolved(
                    spec,
                    ResolveKind::Prefix,
                    version,
                    collect_candidates(&matching, |_| true),
                ),
                None => ResolvedVersion::unsatisfiable(
                    spec,
                    ResolveKind::Prefix,
                    format!("No version matching '{}' found", trimmed),
                ),
            };
        }
        return ResolvedVersion::unsatisfiable(
            spec,
            ResolveKind::Invalid,
            format!("Version '{}' not found", trimmed),
        );
    }

    // 5. Semver constraint via the shared resolver engine.
    // Bare numeric partial versions inside compound constraints (`18 || 20`)
    // would parse as Exact(18.0.0); rewrite them to wildcard form (`18.x`)
    // to keep fuzzy-prefix semantics consistent across spec forms.
    let preprocessed = preprocess_constraint_spec(trimmed);
    let constraint: VersionConstraint = match preprocessed.parse() {
        Ok(c) => c,
        Err(_) => {
            return ResolvedVersion::unsatisfiable(
                spec,
                ResolveKind::Invalid,
                format!("Invalid version spec '{}'", trimmed),
            );
        }
    };

    // Keep the original provider-native string alongside the parsed version.
    let parsed: Vec<(ResolverVersion, &str)> = stable
        .iter()
        .filter_map(|v| {
            normalize_token(&v.version)
                .parse::<ResolverVersion>()
                .ok()
                .map(|parsed| (parsed, v.version.as_str()))
        })
        .collect();

    let mut matching: Vec<&(ResolverVersion, &str)> = parsed
        .iter()
        .filter(|(parsed, _)| constraint.matches(parsed))
        .collect();
    matching.sort_by(|a, b| b.0.cmp(&a.0));

    match matching.first() {
        Some((_, original)) => {
            let candidates = matching
                .iter()
                .skip(1)
                .take(MAX_CANDIDATES)
                .map(|(_, original)| original.to_string())
                .collect();
            ResolvedVersion::resolved(spec, ResolveKind::Constraint, original, candidates)
        }
        None => ResolvedVersion::unsatisfiable(
            spec,
            ResolveKind::Constraint,
            format!("No version satisfying '{}' found", trimmed),
        ),
    }
}

/// Newest version (by version ordering) within a filtered slice.
fn newest<'a>(versions: &[&'a VersionInfo]) -> Option<&'a str> {
    versions
        .iter()
        .max_by(|a, b| cmp_version_strings(&a.version, &b.version))
        .map(|v| v.version.as_str())
}

/// Matching versions newest-first (excluding the winner), capped.
fn collect_candidates<F>(versions: &[&VersionInfo], filter: F) -> Vec<String>
where
    F: Fn(&VersionInfo) -> bool,
{
    let mut matching: Vec<&str> = versions
        .iter()
        .filter(|v| filter(v))
        .map(|v| v.version.as_str())
        .collect();
    matching.sort_by(|a, b| cmp_version_strings(b, a));
    matching
        .into_iter()
        .skip(1)
        .take(MAX_CANDIDATES)
        .map(|s| s.to_string())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    #[test]
    fn apply_alias_translates_known_and_passes_through_unknown() {
        let mut aliases: HashMap<String, HashMap<String, String>> = HashMap::new();
        aliases.insert(
            "node".to_string(),
            HashMap::from([
                ("my-lts".to_string(), "20".to_string()),
                ("prod".to_string(), "^18".to_string()),
            ]),
        );

        // Known alias -> its spec.
        assert_eq!(apply_alias("node", "my-lts", &aliases), "20");
        assert_eq!(apply_alias("node", "prod", &aliases), "^18");
        // Whitespace around the name is tolerated.
        assert_eq!(apply_alias("node", "  my-lts  ", &aliases), "20");
        // Unknown name / unknown env-type / builtin alias pass through unchanged.
        assert_eq!(apply_alias("node", "18.19.0", &aliases), "18.19.0");
        assert_eq!(apply_alias("node", "lts", &aliases), "lts");
        assert_eq!(apply_alias("python", "my-lts", &aliases), "my-lts");
    }

    #[test]
    fn apply_alias_then_resolve_spec_yields_concrete_version() {
        let mut aliases: HashMap<String, HashMap<String, String>> = HashMap::new();
        aliases.insert(
            "node".to_string(),
            HashMap::from([("my-lts".to_string(), "20".to_string())]),
        );
        let spec = apply_alias("node", "my-lts", &aliases);
        let resolved = resolve_spec("node", &spec, &node_versions(), false);
        // `20` fuzzy-resolves to newest 20.x.
        assert_eq!(resolved.version.as_deref(), Some("20.12.2"));
    }

    fn version(v: &str) -> VersionInfo {
        VersionInfo {
            version: v.to_string(),
            release_date: None,
            deprecated: false,
            yanked: false,
        }
    }

    fn node_versions() -> Vec<VersionInfo> {
        // Deliberately unordered to prove resolution is order-independent.
        vec![
            version("20.11.1"),
            version("22.2.0"),
            version("18.19.0"),
            version("21.6.1"),
            version("20.12.2"),
            version("2.5.0"),
            version("22.0.0-rc.1"),
        ]
    }

    #[test]
    fn prefix_does_not_match_longer_major() {
        // The old starts_with logic let "2" match "20.x" — must not happen.
        let result = resolve_spec("node", "2", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Prefix);
        assert_eq!(result.version.as_deref(), Some("2.5.0"));
    }

    #[test]
    fn prefix_major_resolves_newest_minor() {
        let result = resolve_spec("node", "20", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Prefix);
        assert_eq!(result.version.as_deref(), Some("20.12.2"));
    }

    #[test]
    fn prefix_major_minor_resolves_newest_patch() {
        let versions = vec![
            version("3.12.1"),
            version("3.12.4"),
            version("3.11.9"),
            version("3.13.0"),
        ];
        let result = resolve_spec("python", "3.12", &versions, false);
        assert_eq!(result.kind, ResolveKind::Prefix);
        assert_eq!(result.version.as_deref(), Some("3.12.4"));
    }

    #[test]
    fn prefix_with_v_prefix_input() {
        let result = resolve_spec("node", "v20", &node_versions(), false);
        assert_eq!(result.version.as_deref(), Some("20.12.2"));
    }

    #[test]
    fn prefix_no_match_is_unsatisfiable() {
        let result = resolve_spec("node", "99", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Prefix);
        assert!(!result.satisfiable);
        assert!(result.version.is_none());
    }

    #[test]
    fn alias_latest_excludes_prerelease() {
        let result = resolve_spec("node", "latest", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Alias);
        assert_eq!(result.version.as_deref(), Some("22.2.0"));
    }

    #[test]
    fn alias_latest_includes_prerelease_when_allowed() {
        let versions = vec![version("1.0.0"), version("2.0.0-beta.1")];
        let result = resolve_spec("node", "latest", &versions, true);
        assert_eq!(result.version.as_deref(), Some("2.0.0-beta.1"));
    }

    #[test]
    fn alias_lts_node_picks_even_major() {
        let result = resolve_spec("node", "lts", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Alias);
        // Newest even-major: 22.2.0
        assert_eq!(result.version.as_deref(), Some("22.2.0"));
    }

    #[test]
    fn alias_lts_non_node_is_latest_stable() {
        let versions = vec![version("1.70.0"), version("1.79.0"), version("1.75.0")];
        let result = resolve_spec("rust", "lts", &versions, false);
        assert_eq!(result.version.as_deref(), Some("1.79.0"));
    }

    #[test]
    fn alias_stable_skips_deprecated_and_yanked() {
        let mut deprecated = version("9.9.9");
        deprecated.deprecated = true;
        let mut yanked = version("9.9.8");
        yanked.yanked = true;
        let versions = vec![deprecated, yanked, version("9.0.0")];
        let result = resolve_spec("node", "stable", &versions, false);
        assert_eq!(result.version.as_deref(), Some("9.0.0"));
    }

    #[test]
    fn named_lts_resolves_codename_major() {
        let result = resolve_spec("node", "lts-iron", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::NamedLts);
        assert_eq!(result.version.as_deref(), Some("20.12.2"));
    }

    #[test]
    fn named_lts_slash_form() {
        let result = resolve_spec("node", "lts/hydrogen", &node_versions(), false);
        assert_eq!(result.version.as_deref(), Some("18.19.0"));
    }

    #[test]
    fn named_lts_unknown_codename_errors() {
        let result = resolve_spec("node", "lts-zinc", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::NamedLts);
        assert!(!result.satisfiable);
        assert!(result.message.as_deref().unwrap().contains("zinc"));
    }

    #[test]
    fn named_lts_rejected_for_non_node() {
        let result = resolve_spec("python", "lts-iron", &node_versions(), false);
        assert!(!result.satisfiable);
    }

    #[test]
    fn exact_match_wins_over_prefix() {
        let versions = vec![version("20"), version("20.11.1")];
        let result = resolve_spec("java", "20", &versions, false);
        assert_eq!(result.kind, ResolveKind::Exact);
        assert_eq!(result.version.as_deref(), Some("20"));
    }

    #[test]
    fn exact_match_normalizes_v_prefix() {
        let versions = vec![version("v20.11.1")];
        let result = resolve_spec("node", "20.11.1", &versions, false);
        assert_eq!(result.kind, ResolveKind::Exact);
        assert_eq!(result.version.as_deref(), Some("v20.11.1"));
    }

    #[test]
    fn exact_match_allows_prerelease_spec() {
        let result = resolve_spec("node", "22.0.0-rc.1", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Exact);
        assert_eq!(result.version.as_deref(), Some("22.0.0-rc.1"));
        assert!(result.is_prerelease);
    }

    #[test]
    fn constraint_caret_resolves_newest_in_major() {
        let result = resolve_spec("node", "^20", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Constraint);
        assert_eq!(result.version.as_deref(), Some("20.12.2"));
    }

    #[test]
    fn constraint_tilde() {
        let versions = vec![version("1.2.3"), version("1.2.9"), version("1.3.0")];
        let result = resolve_spec("node", "~1.2.3", &versions, false);
        assert_eq!(result.version.as_deref(), Some("1.2.9"));
    }

    #[test]
    fn constraint_gte() {
        let versions = vec![version("1.69.0"), version("1.70.0"), version("1.79.0")];
        let result = resolve_spec("rust", ">=1.70", &versions, false);
        assert_eq!(result.version.as_deref(), Some("1.79.0"));
    }

    #[test]
    fn constraint_wildcard() {
        let result = resolve_spec("node", "20.x", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Constraint);
        assert_eq!(result.version.as_deref(), Some("20.12.2"));
    }

    #[test]
    fn constraint_or_bare_majors_keep_prefix_semantics() {
        // Bare numeric tokens in compound constraints are rewritten to
        // wildcards (`18 || 20` -> `18.x || 20.x`), matching mise semantics.
        let result = resolve_spec("node", "18 || 20", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Constraint);
        assert_eq!(result.version.as_deref(), Some("20.12.2"));
    }

    #[test]
    fn constraint_range_and() {
        let result = resolve_spec("node", ">=20 <21", &node_versions(), false);
        assert_eq!(result.version.as_deref(), Some("20.12.2"));
    }

    #[test]
    fn constraint_no_match() {
        let result = resolve_spec("node", "^99", &node_versions(), false);
        assert!(!result.satisfiable);
        assert_eq!(result.kind, ResolveKind::Constraint);
    }

    #[test]
    fn constraint_excludes_prerelease_by_default() {
        let versions = vec![version("22.0.0-rc.1"), version("21.6.1")];
        let result = resolve_spec("node", ">=21", &versions, false);
        assert_eq!(result.version.as_deref(), Some("21.6.1"));
    }

    #[test]
    fn empty_spec_is_invalid() {
        let result = resolve_spec("node", "  ", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Invalid);
        assert!(!result.satisfiable);
    }

    #[test]
    fn garbage_spec_is_invalid() {
        let result = resolve_spec("node", "not-a-version", &node_versions(), false);
        assert_eq!(result.kind, ResolveKind::Invalid);
        assert!(!result.satisfiable);
    }

    #[test]
    fn go_style_versions_normalize() {
        let versions = vec![version("go1.22.1"), version("go1.21.8")];
        let result = resolve_spec("go", "1.22", &versions, false);
        assert_eq!(result.version.as_deref(), Some("go1.22.1"));
    }

    #[test]
    fn go_rc_segment_not_prefix_matched() {
        // `1.22rc1` has a partial second segment; prefix `1.22` must not match it.
        let versions = vec![version("1.22rc1"), version("1.21.8")];
        let result = resolve_spec("go", "1.22", &versions, false);
        assert!(!result.satisfiable);
    }

    #[test]
    fn candidates_are_reported_newest_first() {
        let result = resolve_spec("node", "20", &node_versions(), false);
        assert_eq!(result.candidates, vec!["20.11.1".to_string()]);
    }

    #[test]
    fn cmp_version_strings_handles_non_semver() {
        assert_eq!(cmp_version_strings("nightly", "nightly"), Ordering::Equal);
        assert_eq!(cmp_version_strings("1.10.0", "1.9.0"), Ordering::Greater);
        assert_eq!(cmp_version_strings("v1.2.3", "1.2.3"), Ordering::Equal);
    }

    #[test]
    fn is_prerelease_detection() {
        assert!(is_prerelease_version("1.0.0-beta.1"));
        assert!(is_prerelease_version("22.0.0-rc.1"));
        assert!(is_prerelease_version("nightly-2026-01-01"));
        assert!(!is_prerelease_version("1.0.0"));
        assert!(!is_prerelease_version("20.11.1"));
    }
}
