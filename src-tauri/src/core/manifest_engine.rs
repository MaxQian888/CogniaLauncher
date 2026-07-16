//! Declarative manifest lifecycle engine (Homebrew-bundle-inspired).
//!
//! Four verbs over `cognia.toml` + `cognia.lock`:
//!
//! - **dump**: reverse-engineer a manifest from the currently installed
//!   packages (provider filter, optional exact versions, merge into an
//!   existing manifest)
//! - **check**: read-only diff between manifest intent and installed state —
//!   satisfied / missing / outdated / extraneous / incompatible, never
//!   silently dropping entries
//! - **apply**: install what's missing. Locked versions are respected by
//!   default (cargo build semantics); `update = true` re-resolves and
//!   rewrites the lock (cargo update semantics). Environments delegate to
//!   `EnvironmentManager` — version switching is never reimplemented here.
//! - **cleanup**: uninstall installed packages absent from the manifest.
//!   Dry-run by default; `force = true` actually removes (brew bundle
//!   cleanup semantics).
//!
//! Scope: a manifest is either project-local (searched upward from a
//! directory), machine-global (app state dir), or a custom path.

use crate::config::lockfile::{
    Lockfile, LockedPackage, GLOBAL_LOCKFILE_FILENAME, LOCKFILE_FILENAME,
};
use crate::config::manifest::{
    DetailedPackageDep, HookCommand, Manifest, ManifestChain, ManifestMeta, PackageDep,
    GLOBAL_MANIFEST_FILENAME, MANIFEST_FILENAME,
};
use crate::config::Settings;
use crate::core::batch::{BatchManager, BatchResult};
use crate::core::environment::EnvironmentManager;
use crate::core::custom_package_installer::{install_custom_package, CustomInstallContext};
use crate::core::manifest_hooks::{run_hooks, HookContext, HookOutcome};
use crate::core::manifest_trust::{
    canonical_manifest_path, manifest_has_security_content, manifest_security_hash,
    manifest_security_lines, TrustRegistry, TrustStatus,
};
use crate::error::CogniaResult;
use crate::platform::env::current_platform;
use crate::platform::fs;
use crate::provider::{InstalledFilter, InstalledPackage, ProviderRegistry, UninstallRequest};
use crate::resolver::{Version, VersionConstraint};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::RwLock;

// ---------------------------------------------------------------------------
// Scope resolution
// ---------------------------------------------------------------------------

/// Where the manifest + lock live.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum ManifestScope {
    /// Searched upward from `dir` (defaults to cwd at the command layer).
    Project { dir: String },
    /// Machine-wide manifest in the app state directory.
    Global,
    /// Explicit manifest path; the lock sits next to it.
    Custom { manifest_path: String },
}

/// Resolved on-disk locations for a scope.
#[derive(Debug, Clone, Serialize)]
pub struct ManifestPaths {
    pub manifest_path: String,
    pub lock_path: String,
    pub manifest_exists: bool,
    pub lock_exists: bool,
}

pub async fn resolve_scope(
    scope: &ManifestScope,
    settings: &Settings,
) -> CogniaResult<ManifestPaths> {
    let (manifest_path, lock_path): (PathBuf, PathBuf) = match scope {
        ManifestScope::Project { dir } => {
            let start = PathBuf::from(dir);
            // An existing manifest upward wins; otherwise target `dir` itself.
            let manifest = Manifest::find_manifest(&start)
                .unwrap_or_else(|| start.join(MANIFEST_FILENAME));
            let lock = manifest
                .parent()
                .map(|parent| parent.join(LOCKFILE_FILENAME))
                .unwrap_or_else(|| PathBuf::from(LOCKFILE_FILENAME));
            (manifest, lock)
        }
        ManifestScope::Global => {
            let state_dir = settings.get_state_dir();
            (
                state_dir.join(GLOBAL_MANIFEST_FILENAME),
                state_dir.join(GLOBAL_LOCKFILE_FILENAME),
            )
        }
        ManifestScope::Custom { manifest_path } => {
            let manifest = PathBuf::from(manifest_path);
            let lock = manifest
                .parent()
                .map(|parent| parent.join(LOCKFILE_FILENAME))
                .unwrap_or_else(|| PathBuf::from(LOCKFILE_FILENAME));
            (manifest, lock)
        }
    };

    Ok(ManifestPaths {
        manifest_exists: fs::exists(&manifest_path).await,
        lock_exists: fs::exists(&lock_path).await,
        manifest_path: manifest_path.to_string_lossy().to_string(),
        lock_path: lock_path.to_string_lossy().to_string(),
    })
}

/// Load the manifest chain for a scope: the full `cognia.toml` /
/// `cognia.local.toml` ancestor chain for project scope, a single synthetic
/// layer for global/custom scopes (empty chain when the file is absent).
pub async fn load_scope_chain(
    scope: &ManifestScope,
    paths: &ManifestPaths,
) -> CogniaResult<ManifestChain> {
    match scope {
        ManifestScope::Project { dir } => Ok(ManifestChain::discover(Path::new(dir)).await),
        _ => {
            if !paths.manifest_exists {
                return Ok(ManifestChain::default());
            }
            let path = PathBuf::from(&paths.manifest_path);
            let manifest = Manifest::load(&path).await?;
            Ok(ManifestChain::single(
                path,
                crate::config::manifest::ManifestLayerKind::Project,
                manifest,
            ))
        }
    }
}

// ---------------------------------------------------------------------------
// Report types (IPC data structs: bare snake_case)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CheckEntryStatus {
    /// Installed and satisfies the manifest constraint.
    Satisfied,
    /// In the manifest but not installed.
    Missing,
    /// Installed but the version violates the manifest constraint.
    Outdated,
    /// Installed (globally) but absent from the manifest.
    Extraneous,
    /// In the manifest but not applicable here (platform filter).
    Incompatible,
}

#[derive(Debug, Clone, Serialize)]
pub struct CheckEntry {
    pub name: String,
    pub provider: Option<String>,
    pub required_version: Option<String>,
    pub installed_version: Option<String>,
    pub locked_version: Option<String>,
    pub status: CheckEntryStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    pub optional: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct CheckReport {
    pub entries: Vec<CheckEntry>,
    pub satisfied: usize,
    pub missing: usize,
    pub outdated: usize,
    pub extraneous: usize,
    pub incompatible: usize,
    /// True when anything needs action (missing or outdated).
    pub drift: bool,
    /// Whether the manifest's config hash matches the lock's recorded hash
    /// (`None` = no lock passed, or the lock predates config-hash tracking).
    #[serde(default)]
    pub config_hash_matched: Option<bool>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct DumpOptions {
    /// Restrict to these provider ids (None = all package-surface providers).
    #[serde(default)]
    pub providers: Option<Vec<String>>,
    /// Record exact installed versions instead of unconstrained entries.
    #[serde(default)]
    pub include_versions: bool,
    /// Merge into the existing manifest instead of replacing its packages.
    #[serde(default)]
    pub merge: bool,
}

/// Where applied environment versions are pinned. Project-scoped applies write
/// tool-native local pins; everything else updates the global default.
#[derive(Debug, Clone, Copy, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PinScope {
    #[default]
    Global,
    Local,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct ApplyOptions {
    /// Re-resolve latest versions and rewrite the lock (cargo-update
    /// semantics). Default false: locked versions are respected.
    #[serde(default)]
    pub update: bool,
    /// Manifest profile overlay (extra package layer).
    #[serde(default)]
    pub profile: Option<String>,
    /// Plan without executing.
    #[serde(default)]
    pub dry_run: bool,
    /// Frozen (CI) mode — pnpm --frozen-lockfile semantics: refuse to apply
    /// when the lockfile is missing, has no recorded config hash, the
    /// manifest changed since the lock was written, a manifest package is
    /// absent from the lock, or a realized version violates its pin.
    #[serde(default)]
    pub frozen: bool,
    /// Where applied environment versions are pinned. Defaults to global; a
    /// project-scoped apply passes `Local` to write tool-native local pins in
    /// the manifest directory instead.
    #[serde(default)]
    pub pin_scope: PinScope,
}

/// Prompt returned when a manifest's hooks need an explicit trust grant
/// before they may execute. The apply/update performed NO side effects.
#[derive(Debug, Clone, Serialize)]
pub struct TrustPrompt {
    /// Canonicalized manifest path (the trust registry key).
    pub manifest_path: String,
    /// Hash to pass to `manifest_trust_grant`.
    pub hooks_hash: String,
    /// Every hook command the manifest declares, for user review.
    pub commands: Vec<String>,
    /// "untrusted" (never seen) or "changed" (hooks edited since the grant).
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ApplyReport {
    /// Specs that were (or would be) installed.
    pub planned: Vec<String>,
    pub result: Option<BatchResult>,
    /// Environment versions applied (env_type -> version).
    pub environments_applied: Vec<String>,
    pub environment_errors: Vec<String>,
    /// Environments declared only for other platforms (info-level, never
    /// silently dropped).
    pub environments_skipped: Vec<String>,
    /// Set when hooks require a trust grant first — the run was a no-op.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trust_required: Option<TrustPrompt>,
    /// Per-hook outcomes from this run (post_install / pre_update / post_update).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub hook_outcomes: Vec<HookOutcome>,
    /// Set when a non-downgraded hook failed; the operation aborted there.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hook_failure: Option<String>,
    /// Custom packages realized by this run (`name@version`).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub custom_installed: Vec<String>,
    /// Per-custom-package failures (install or missing binaries).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub custom_errors: Vec<String>,
    /// Whether the manifest's config hash matched the lock's recorded hash
    /// (`None` = lock absent or predates config-hash tracking).
    pub config_hash_matched: Option<bool>,
    /// Tier A/B verification outcomes for realized installs.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub verifications: Vec<crate::core::manifest_verify::VerificationEntry>,
    /// Whether this run enforced frozen semantics.
    pub frozen: bool,
    pub lock_written: bool,
    pub dry_run: bool,
}

impl ApplyReport {
    fn empty(dry_run: bool) -> Self {
        Self {
            planned: Vec::new(),
            result: None,
            environments_applied: Vec::new(),
            environment_errors: Vec::new(),
            environments_skipped: Vec::new(),
            trust_required: None,
            hook_outcomes: Vec::new(),
            hook_failure: None,
            custom_installed: Vec::new(),
            custom_errors: Vec::new(),
            config_hash_matched: None,
            verifications: Vec::new(),
            frozen: false,
            lock_written: false,
            dry_run,
        }
    }
}

/// Pure frozen pre-flight decision (unit-testable without a registry).
///
/// `missing_from_lock` lists actionable manifest packages absent from the
/// lock. Returns `Ok(config_hash_matched)` or the drift error.
pub fn evaluate_frozen_preflight(
    frozen: bool,
    update: bool,
    lock_present: bool,
    lock_config_hash: Option<&str>,
    manifest_config_hash: &str,
    missing_from_lock: &[String],
) -> Result<Option<bool>, String> {
    let matched = lock_config_hash.map(|hash| hash == manifest_config_hash);

    if !frozen {
        return Ok(matched);
    }
    if update {
        return Err("--frozen and --update are mutually exclusive".to_string());
    }
    if !lock_present {
        return Err("lockfile is missing; run apply once to create it".to_string());
    }
    match matched {
        None => Err(
            "lockfile has no recorded config hash (predates v2); re-run apply to re-lock"
                .to_string(),
        ),
        Some(false) => Err("manifest changed since the lockfile was written".to_string()),
        Some(true) => {
            if let Some(name) = missing_from_lock.first() {
                return Err(format!("package '{}' is not in the lockfile", name));
            }
            Ok(Some(true))
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct CleanupOptions {
    /// Actually uninstall; default is a dry-run listing.
    #[serde(default)]
    pub force: bool,
    #[serde(default)]
    pub profile: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CleanupReport {
    /// Installed packages not covered by the manifest.
    pub candidates: Vec<CleanupCandidate>,
    /// Names actually removed (force runs only).
    pub removed: Vec<String>,
    pub errors: Vec<String>,
    pub dry_run: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct CleanupCandidate {
    pub name: String,
    pub version: String,
    pub provider: String,
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

pub struct ManifestEngine {
    registry: Arc<RwLock<ProviderRegistry>>,
    settings: Settings,
}

fn current_platform_key() -> String {
    format!("{:?}", current_platform()).to_lowercase()
}

fn dep_spec_string(dep: &PackageDep, locked: Option<&LockedPackage>, update: bool) -> String {
    let name = dep.name();
    let provider = dep.provider();
    // Respect the lock unless an update was requested; fall back to the
    // manifest's own version pin.
    let version = if update {
        dep.version().filter(|v| is_exact_version(v))
    } else {
        locked
            .map(|l| l.version.as_str())
            .or_else(|| dep.version().filter(|v| is_exact_version(v)))
    };

    let mut spec = String::new();
    if let Some(provider) = provider {
        spec.push_str(provider);
        spec.push(':');
    }
    spec.push_str(name);
    if let Some(version) = version {
        spec.push('@');
        spec.push_str(version);
    }
    spec
}

/// Whether a manifest version string is an exact version (installable as-is)
/// rather than a range constraint.
fn is_exact_version(value: &str) -> bool {
    let v = value.trim();
    !v.is_empty()
        && !v.contains('*')
        && !v.starts_with('^')
        && !v.starts_with('~')
        && !v.starts_with('>')
        && !v.starts_with('<')
        && !v.starts_with('=')
        && v != "latest"
}

/// Whether `installed` satisfies the manifest `constraint` string.
/// Unparseable constraints fall back to exact string comparison.
fn version_satisfies(constraint: &str, installed: &str) -> bool {
    match (
        constraint.parse::<VersionConstraint>(),
        installed.parse::<Version>(),
    ) {
        (Ok(parsed_constraint), Ok(parsed_version)) => parsed_constraint.matches(&parsed_version),
        _ => constraint.trim() == installed.trim(),
    }
}

impl ManifestEngine {
    pub fn new(registry: Arc<RwLock<ProviderRegistry>>, settings: Settings) -> Self {
        Self { registry, settings }
    }

    /// Collect installed packages across package-surface providers.
    async fn collect_installed(
        &self,
        provider_filter: Option<&[String]>,
    ) -> Vec<InstalledPackage> {
        let registry = self.registry.read().await;
        let mut installed = Vec::new();

        for provider_id in registry.list() {
            if let Some(filter) = provider_filter {
                if !filter.iter().any(|id| id == provider_id) {
                    continue;
                }
            }
            let Some(info) = registry.get_provider_info(provider_id) else {
                continue;
            };
            // Only package-surface providers participate (skip pure version
            // managers — their "packages" are runtime versions).
            if !info.appears_in_packages || !info.enabled {
                continue;
            }
            let Some(provider) = registry.get(provider_id) else {
                continue;
            };
            if !provider.is_available().await {
                continue;
            }
            if let Ok(packages) = provider
                .list_installed(InstalledFilter {
                    global_only: true,
                    name_filter: None,
                })
                .await
            {
                installed.extend(packages);
            }
        }

        installed
    }

    /// Reverse-engineer a manifest from the installed state.
    pub async fn dump(&self, existing: Option<Manifest>, options: DumpOptions) -> Manifest {
        let installed = self
            .collect_installed(options.providers.as_deref())
            .await;

        let mut manifest = if options.merge {
            existing.unwrap_or_default()
        } else {
            let mut fresh = Manifest::default();
            if let Some(existing) = existing {
                // Replacing packages still preserves non-package sections.
                fresh.project = existing.project;
                fresh.environments = existing.environments;
                fresh.custom_packages = existing.custom_packages;
                fresh.platforms = existing.platforms;
                fresh.profiles = existing.profiles;
                fresh.hooks = existing.hooks;
                fresh.meta = existing.meta;
            }
            fresh
        };

        let mut seen: std::collections::HashSet<String> = manifest
            .packages
            .iter()
            .map(|dep| {
                format!(
                    "{}/{}",
                    dep.provider().unwrap_or("").to_lowercase(),
                    dep.name().to_lowercase()
                )
            })
            .collect();

        let mut additions: Vec<PackageDep> = Vec::new();
        for pkg in installed {
            let key = format!(
                "{}/{}",
                pkg.provider.to_lowercase(),
                pkg.name.to_lowercase()
            );
            if !seen.insert(key) {
                continue;
            }
            additions.push(PackageDep::Detailed(DetailedPackageDep {
                name: pkg.name,
                version: options.include_versions.then_some(pkg.version),
                provider: Some(pkg.provider),
                optional: false,
                platforms: Vec::new(),
            }));
        }
        additions.sort_by(|a, b| {
            a.provider()
                .unwrap_or("")
                .cmp(b.provider().unwrap_or(""))
                .then_with(|| a.name().cmp(b.name()))
        });
        manifest.packages.extend(additions);
        manifest
    }

    /// Read-only diff between manifest intent and installed state.
    pub async fn check(
        &self,
        manifest: &Manifest,
        lock: Option<&Lockfile>,
        profile: Option<&str>,
    ) -> CheckReport {
        let platform = current_platform_key();
        let deps = manifest.get_effective_packages(&platform, profile);
        let installed = self.collect_installed(None).await;

        // installed lookup: (provider, name) and name-only fallback
        let mut by_provider_name: HashMap<String, &InstalledPackage> = HashMap::new();
        let mut by_name: HashMap<String, &InstalledPackage> = HashMap::new();
        for pkg in &installed {
            by_provider_name.insert(
                format!(
                    "{}/{}",
                    pkg.provider.to_lowercase(),
                    pkg.name.to_lowercase()
                ),
                pkg,
            );
            by_name.entry(pkg.name.to_lowercase()).or_insert(pkg);
        }

        let mut entries = Vec::new();
        let mut covered: std::collections::HashSet<String> = std::collections::HashSet::new();

        for dep in &deps {
            let name = dep.name();
            let provider = dep.provider();
            let locked = lock.and_then(|l| l.get_package(name));

            // Platform-incompatible entries are reported, never dropped.
            if !dep.supports_platform(&platform) {
                entries.push(CheckEntry {
                    name: name.to_string(),
                    provider: provider.map(str::to_string),
                    required_version: dep.version().map(str::to_string),
                    installed_version: None,
                    locked_version: locked.map(|l| l.version.clone()),
                    status: CheckEntryStatus::Incompatible,
                    reason: Some(format!("not applicable on platform '{}'", platform)),
                    optional: dep.is_optional(),
                });
                continue;
            }

            let found = match provider {
                Some(provider) => by_provider_name
                    .get(&format!("{}/{}", provider.to_lowercase(), name.to_lowercase()))
                    .copied(),
                None => by_name.get(&name.to_lowercase()).copied(),
            };

            match found {
                Some(pkg) => {
                    covered.insert(format!(
                        "{}/{}",
                        pkg.provider.to_lowercase(),
                        pkg.name.to_lowercase()
                    ));
                    // The effective requirement: locked exact version when
                    // present, else the manifest constraint.
                    let requirement = locked
                        .map(|l| l.version.clone())
                        .or_else(|| dep.version().map(str::to_string));
                    let status = match &requirement {
                        Some(required) if !version_satisfies(required, &pkg.version) => {
                            CheckEntryStatus::Outdated
                        }
                        _ => CheckEntryStatus::Satisfied,
                    };
                    entries.push(CheckEntry {
                        name: name.to_string(),
                        provider: provider.map(str::to_string),
                        required_version: dep.version().map(str::to_string),
                        installed_version: Some(pkg.version.clone()),
                        locked_version: locked.map(|l| l.version.clone()),
                        status,
                        reason: None,
                        optional: dep.is_optional(),
                    });
                }
                None => {
                    entries.push(CheckEntry {
                        name: name.to_string(),
                        provider: provider.map(str::to_string),
                        required_version: dep.version().map(str::to_string),
                        installed_version: None,
                        locked_version: locked.map(|l| l.version.clone()),
                        status: CheckEntryStatus::Missing,
                        reason: None,
                        optional: dep.is_optional(),
                    });
                }
            }
        }

        // Installed-but-unmanaged packages (cleanup candidates).
        for pkg in &installed {
            let key = format!(
                "{}/{}",
                pkg.provider.to_lowercase(),
                pkg.name.to_lowercase()
            );
            if covered.contains(&key) {
                continue;
            }
            // Name-only manifest entries cover any provider.
            let name_covered = deps
                .iter()
                .any(|dep| dep.provider().is_none() && dep.name().eq_ignore_ascii_case(&pkg.name));
            if name_covered {
                continue;
            }
            entries.push(CheckEntry {
                name: pkg.name.clone(),
                provider: Some(pkg.provider.clone()),
                required_version: None,
                installed_version: Some(pkg.version.clone()),
                locked_version: None,
                status: CheckEntryStatus::Extraneous,
                reason: None,
                optional: false,
            });
        }

        let count = |status: CheckEntryStatus| {
            entries
                .iter()
                .filter(|entry| entry.status == status)
                .count()
        };
        let missing = count(CheckEntryStatus::Missing);
        let outdated = count(CheckEntryStatus::Outdated);
        // Manifest-vs-lock drift: only computable when the lock both exists
        // and records a config hash (v2+).
        let config_hash_matched = lock
            .and_then(|l| l.config_hash.as_deref())
            .map(|recorded| recorded == manifest.config_hash());
        CheckReport {
            satisfied: count(CheckEntryStatus::Satisfied),
            extraneous: count(CheckEntryStatus::Extraneous),
            incompatible: count(CheckEntryStatus::Incompatible),
            drift: missing > 0 || outdated > 0,
            missing,
            outdated,
            entries,
            config_hash_matched,
        }
    }

    /// Install missing/outdated manifest entries and (re)write the lock.
    ///
    /// `chain` carries every manifest layer governing the scope — the full
    /// `cognia.toml` / `cognia.local.toml` ancestor chain for project scope,
    /// or a single synthetic layer ([`ManifestChain::single`]) for global /
    /// custom scopes. Planning runs over the merged effective view; trust is
    /// evaluated PER LAYER and hooks execute per layer in their own directory.
    /// `default_trusted` is set for global-scope manifests (authored locally,
    /// never prompted). `lock_present` reflects whether the lockfile existed
    /// on disk (frozen mode refuses to apply without one).
    pub async fn apply(
        &self,
        chain: &ManifestChain,
        lock: &mut Lockfile,
        options: ApplyOptions,
        default_trusted: bool,
        lock_present: bool,
    ) -> CogniaResult<ApplyReport> {
        let merged = chain.merged();
        let manifest = &merged;
        // Anchor for env pinning, custom-package hook context and the lock:
        // the nearest project layer (falling back to the nearest layer).
        let manifest_path: PathBuf = chain
            .nearest_project()
            .or_else(|| chain.nearest())
            .map(|layer| layer.path.clone())
            .unwrap_or_else(|| PathBuf::from(MANIFEST_FILENAME));
        let manifest_path = manifest_path.as_path();

        // Trust gate: an untrusted (or changed) LAYER with any security
        // surface (hooks OR an `[env]` block) stops the whole apply BEFORE any
        // side effects — apply is an explicit action, so unlike shell-hook
        // activation it fails fast instead of skipping the layer. One trust
        // grant per layer covers both apply and shell-hook activation. Dry
        // runs never execute side effects, so planning stays available
        // without a grant.
        if !options.dry_run {
            if let Some(prompt) = evaluate_chain_trust(chain, default_trusted).await? {
                let mut report = ApplyReport::empty(false);
                report.trust_required = Some(prompt);
                return Ok(report);
            }
        }

        let report = self
            .check(manifest, Some(lock), options.profile.as_deref())
            .await;

        // Plan: every missing or outdated, non-optional, compatible entry.
        let platform = current_platform_key();
        let redactor = manifest_redactor(manifest, &platform, options.profile.as_deref());
        let deps = manifest.get_effective_packages(&platform, options.profile.as_deref());
        let mut planned: Vec<String> = Vec::new();
        for entry in &report.entries {
            let actionable = matches!(
                entry.status,
                CheckEntryStatus::Missing | CheckEntryStatus::Outdated
            );
            if !actionable || entry.optional {
                continue;
            }
            let Some(dep) = deps.iter().find(|dep| {
                dep.name() == entry.name
                    && dep.provider().map(str::to_string) == entry.provider
            }) else {
                continue;
            };
            let locked = lock.get_package(dep.name());
            planned.push(dep_spec_string(dep, locked, options.update));
        }

        // ── Frozen pre-flight (BEFORE any side effects, environments
        // included): refuse on missing lock / missing config hash / manifest
        // drift / packages absent from the lock. Non-frozen runs only record
        // the hash comparison.
        let manifest_hash = manifest.config_hash();
        let missing_from_lock: Vec<String> = report
            .entries
            .iter()
            .filter(|entry| {
                matches!(
                    entry.status,
                    CheckEntryStatus::Missing | CheckEntryStatus::Outdated
                ) && !entry.optional
                    && lock.get_package(&entry.name).is_none()
            })
            .map(|entry| entry.name.clone())
            .collect();
        let config_hash_matched = evaluate_frozen_preflight(
            options.frozen,
            options.update,
            lock_present,
            lock.config_hash.as_deref(),
            &manifest_hash,
            &missing_from_lock,
        )
        .map_err(crate::error::CogniaError::LockfileDrift)?;
        if config_hash_matched == Some(false) && !options.frozen {
            log::warn!(
                "manifest changed since the lockfile was written (non-frozen apply proceeds)"
            );
        }

        // Environments delegate to the EnvironmentManager (never reimplement
        // version switching here). The effective map merges the base layer,
        // the current platform's overlay, and the selected profile.
        let effective_environments =
            manifest.get_effective_environments(&platform, options.profile.as_deref());
        let environments_skipped = manifest.platform_skipped_environments(&platform);
        let mut environments_applied = Vec::new();
        let mut environment_errors = Vec::new();
        if !options.dry_run && !effective_environments.is_empty() {
            let env_manager = EnvironmentManager::new(self.registry.clone());
            let manifest_dir = manifest_path.parent();
            for (env_type, spec) in &effective_environments {
                // Locked version wins over a fuzzy spec (cargo build
                // semantics, matching packages) unless an update re-resolves.
                let locked_env = lock.get_environment(env_type).cloned();
                let install_version: String = match &locked_env {
                    Some(locked)
                        if !options.update
                            && crate::core::environment::version_satisfies(
                                &locked.version,
                                &spec.version,
                            ) =>
                    {
                        locked.version.clone()
                    }
                    _ => spec.version.clone(),
                };
                let result = async {
                    let provider = spec.provider.as_deref();
                    env_manager
                        .install_version(env_type, &install_version, provider)
                        .await?;
                    match (options.pin_scope, manifest_dir) {
                        (PinScope::Local, Some(dir)) => {
                            env_manager
                                .set_local_version(env_type, dir, &install_version, provider)
                                .await
                        }
                        _ => {
                            env_manager
                                .set_global_version(env_type, &install_version, provider)
                                .await
                        }
                    }
                }
                .await;
                match result {
                    Ok(()) => {
                        // Record the realized version (+ artifact provenance
                        // for direct-download providers) in the lock, with
                        // frozen-mode drift/supply-chain verification.
                        match env_manager
                            .resolve_env_lock_info(
                                env_type,
                                &install_version,
                                spec.provider.as_deref(),
                            )
                            .await
                        {
                            Ok(info) => {
                                if options.frozen {
                                    if let Some(locked) = &locked_env {
                                        if !crate::core::environment::version_satisfies(
                                            &info.realized_version,
                                            &locked.version,
                                        ) {
                                            return Err(crate::error::CogniaError::LockfileDrift(
                                                format!(
                                                    "environment version mismatch for {}: locked {}, realized {}",
                                                    env_type, locked.version, info.realized_version
                                                ),
                                            ));
                                        }
                                        if let (Some(locked_artifact), Some(current)) =
                                            (&locked.artifact, &info.artifact)
                                        {
                                            let locked_sha = locked_artifact.checksum.sha256.as_deref();
                                            if let (Some(locked_sha), Some(current_sha)) =
                                                (locked_sha, current.sha256.as_deref())
                                            {
                                                if locked_sha != current_sha {
                                                    return Err(
                                                        crate::error::CogniaError::LockfileDrift(
                                                            format!(
                                                                "environment artifact checksum changed for {}@{} — locked {}, source now publishes {}",
                                                                env_type,
                                                                locked.version,
                                                                locked_sha,
                                                                current_sha
                                                            ),
                                                        ),
                                                    );
                                                }
                                            }
                                        }
                                    }
                                }
                                let artifact = info.artifact.as_ref().map(|a| {
                                    crate::config::lockfile::LockedArtifact {
                                        url: a.url.clone(),
                                        checksum: crate::config::lockfile::ChecksumInfo {
                                            sha256: a.sha256.clone(),
                                            sha512: None,
                                        },
                                    }
                                });
                                lock.lock_environment_with_artifact(
                                    env_type,
                                    &info.realized_version,
                                    &info.provider_id,
                                    artifact,
                                );
                            }
                            Err(_) => {
                                // Resolution is best-effort: fall back to
                                // recording the requested version.
                                lock.lock_environment(
                                    env_type,
                                    &install_version,
                                    spec.provider.as_deref().unwrap_or(""),
                                );
                            }
                        }
                        environments_applied.push(format!("{}@{}", env_type, install_version));
                    }
                    Err(err) => {
                        environment_errors.push(format!("{}: {}", env_type, err));
                    }
                }
            }
        }

        // Custom packages pending install: not yet locked, or update requested.
        let pending_customs: Vec<&crate::config::manifest::CustomPackageDep> = manifest
            .custom_packages
            .iter()
            .filter(|dep| options.update || lock.get_package(&dep.name).is_none())
            .collect();

        if options.dry_run || (planned.is_empty() && pending_customs.is_empty()) {
            // Surface pending custom installs in the dry-run plan (display
            // only — they never reach the BatchManager).
            let mut display_planned = planned;
            for dep in &pending_customs {
                display_planned.push(format!("custom:{}", dep.name));
            }
            // An environments-only apply still mutated the lock's env records
            // above — persist them (with a fresh config hash) even though no
            // package work was planned.
            let lock_written = !options.dry_run && !environments_applied.is_empty();
            if lock_written {
                lock.update_hash();
                lock.set_config_hash(manifest_hash.clone());
            }
            return Ok(ApplyReport {
                planned: display_planned,
                result: None,
                environments_applied,
                environment_errors,
                environments_skipped,
                trust_required: None,
                hook_outcomes: Vec::new(),
                hook_failure: None,
                custom_installed: Vec::new(),
                custom_errors: Vec::new(),
                config_hash_matched,
                verifications: Vec::new(),
                frozen: options.frozen,
                lock_written,
                dry_run: options.dry_run,
            });
        }

        // Execute through the BatchManager (pins + install options enforced).
        let result = if planned.is_empty() {
            None
        } else {
            let manager = BatchManager::new(self.registry.clone(), self.settings.clone());
            Some(
                manager
                    .batch_install(
                        crate::core::batch::BatchInstallRequest {
                            packages: planned.clone(),
                            dry_run: false,
                            parallel: true,
                            force: options.update,
                            global: true,
                        },
                        |_| {},
                    )
                    .await?,
            )
        };

        // ── Tier B verification: realized versions vs the lock (BEFORE the
        // lock is rewritten, so the pre-apply pins are what we compare to).
        // Frozen mode hard-fails on any mismatch; non-frozen records it.
        let successful: &[crate::core::batch::BatchItemResult] = result
            .as_ref()
            .map(|r| r.successful.as_slice())
            .unwrap_or(&[]);
        let mut verifications = Vec::new();
        for item in successful {
            if let Some(locked) = lock.get_package(&item.name) {
                let entry = crate::core::manifest_verify::verify_version_pin(locked, &item.version);
                if options.frozen && !entry.ok {
                    return Err(crate::error::CogniaError::LockfileDrift(format!(
                        "version mismatch for {}: locked {}, realized {}",
                        item.name, locked.version, item.version
                    )));
                }
                verifications.push(entry);
            }
        }

        // Record realized versions in the lock.
        for item in successful {
            lock.lock_package(LockedPackage::new(
                &item.name,
                &item.version,
                &item.provider,
            ));
        }

        // ── Custom packages (github releases / direct URLs) ──
        // Installed AFTER regular packages so post_install hooks see both.
        // The trust gate above already covers per-package post_install
        // commands (they are part of the hooks content hash).
        let mut hook_outcomes = Vec::new();
        let mut hook_failure: Option<String> = None;
        let mut custom_installed = Vec::new();
        let mut custom_errors = Vec::new();
        if !pending_customs.is_empty() {
            let github = github_provider_from_settings(&self.settings);
            let install_ctx = CustomInstallContext {
                github: &github,
                platform: crate::platform::env::current_platform(),
                arch: crate::platform::env::current_arch(),
                shim_base_dir: self.settings.get_root_dir(),
            };
            for dep in pending_customs {
                match install_custom_package(dep, &install_ctx).await {
                    Ok(outcome) => {
                        let mut locked =
                            LockedPackage::new(&outcome.name, &outcome.version, "custom");
                        locked.checksum = outcome.checksum.clone();
                        locked.checksum_source = outcome.checksum_source;
                        locked.source = Some(outcome.source.clone());
                        lock.lock_package(locked);

                        if !outcome.missing_binaries.is_empty() {
                            custom_errors.push(format!(
                                "{}: declared binaries not found after extraction: {}",
                                outcome.name,
                                outcome.missing_binaries.join(", ")
                            ));
                        }

                        // Per-package post_install commands run through the
                        // shared hook executor (abort-by-default semantics).
                        if !dep.post_install.is_empty() {
                            let hooks: Vec<crate::config::manifest::HookCommand> = dep
                                .post_install
                                .iter()
                                .map(|run| crate::config::manifest::HookCommand {
                                    run: run.clone(),
                                    platforms: Vec::new(),
                                    on_failure: None,
                                })
                                .collect();
                            let spec =
                                vec![format!("custom:{}@{}", outcome.name, outcome.version)];
                            let hook_report = run_hooks(
                                &hooks,
                                &HookContext {
                                    manifest_path,
                                    installed_specs: &spec,
                                    platform: &platform,
                                    extra_env: &HashMap::new(),
                                    redactor: &redactor,
                                },
                            )
                            .await;
                            let failure = hook_report.failure_summary();
                            hook_outcomes.extend(hook_report.outcomes);
                            if let Some(failure) = failure {
                                hook_failure =
                                    Some(format!("{} post_install: {}", outcome.name, failure));
                                custom_installed
                                    .push(format!("{}@{}", outcome.name, outcome.version));
                                break;
                            }
                        }

                        custom_installed.push(format!("{}@{}", outcome.name, outcome.version));
                    }
                    Err(err) => custom_errors.push(format!("{}: {}", dep.name, err)),
                }
            }
        }
        lock.update_hash();
        lock.set_config_hash(manifest_hash.clone());

        // Global post_install hooks run after ALL installs succeeded and the
        // lock reflects reality — per layer, parent→child, each in its own
        // layer's directory. A non-downgraded failure aborts the apply
        // (reported via hook_failure; remaining hooks were not run).
        if hook_failure.is_none()
            && !manifest.hooks.post_install.is_empty()
            && (!successful.is_empty() || !custom_installed.is_empty())
        {
            let mut installed_specs: Vec<String> = successful
                .iter()
                .map(|item| format!("{}:{}@{}", item.provider, item.name, item.version))
                .collect();
            installed_specs.extend(custom_installed.iter().map(|entry| format!("custom:{}", entry)));
            let (outcomes, failure) =
                run_chain_hooks(chain, post_install_hooks, &installed_specs, &platform, &redactor)
                    .await;
            hook_failure = failure;
            hook_outcomes.extend(outcomes);
        }

        Ok(ApplyReport {
            planned,
            result,
            environments_applied,
            environment_errors,
            environments_skipped,
            trust_required: None,
            hook_outcomes,
            hook_failure,
            custom_installed,
            custom_errors,
            config_hash_matched,
            verifications,
            frozen: options.frozen,
            lock_written: true,
            dry_run: false,
        })
    }

    /// Uninstall installed packages not covered by the manifest.
    /// Dry-run by default — `force = true` actually removes.
    pub async fn cleanup(
        &self,
        manifest: &Manifest,
        options: CleanupOptions,
    ) -> CogniaResult<CleanupReport> {
        let report = self
            .check(manifest, None, options.profile.as_deref())
            .await;

        let candidates: Vec<CleanupCandidate> = report
            .entries
            .iter()
            .filter(|entry| entry.status == CheckEntryStatus::Extraneous)
            .map(|entry| CleanupCandidate {
                name: entry.name.clone(),
                version: entry.installed_version.clone().unwrap_or_default(),
                provider: entry.provider.clone().unwrap_or_default(),
            })
            .collect();

        if !options.force {
            return Ok(CleanupReport {
                candidates,
                removed: Vec::new(),
                errors: Vec::new(),
                dry_run: true,
            });
        }

        let mut removed = Vec::new();
        let mut errors = Vec::new();
        {
            let registry = self.registry.read().await;
            for candidate in &candidates {
                let Some(provider) = registry.get(&candidate.provider) else {
                    errors.push(format!(
                        "{}: provider '{}' not found",
                        candidate.name, candidate.provider
                    ));
                    continue;
                };
                match provider
                    .uninstall(UninstallRequest {
                        name: candidate.name.clone(),
                        version: None,
                        force: false,
                        ..Default::default()
                    })
                    .await
                {
                    Ok(()) => removed.push(candidate.name.clone()),
                    Err(err) => errors.push(format!("{}: {}", candidate.name, err)),
                }
            }
        }

        Ok(CleanupReport {
            candidates,
            removed,
            errors,
            dry_run: false,
        })
    }

    /// Update manifest packages: stay-in-range by default (rewrite lock only);
    /// `bump = true` also rewrites exact manifest pins to the realized versions
    /// (mise --bump semantics), each pin in the chain layer file that defines
    /// it — a `cognia.local.toml` pin is bumped in the local overlay, never
    /// materialized into the committed project file.
    ///
    /// `chain` / `default_trusted`: see [`Self::apply`]. The caller persists
    /// every file listed in [`UpdateOutcome::bumped_files`].
    pub async fn update(
        &self,
        chain: &mut ManifestChain,
        lock: &mut Lockfile,
        bump: bool,
        packages: Option<Vec<String>>,
        default_trusted: bool,
    ) -> CogniaResult<UpdateOutcome> {
        // Same trust gate as apply(): a security surface never runs without a grant.
        if let Some(prompt) = evaluate_chain_trust(chain, default_trusted).await? {
            let mut report = ApplyReport::empty(false);
            report.trust_required = Some(prompt);
            return Ok(UpdateOutcome {
                report,
                bumped_files: Vec::new(),
            });
        }

        let merged = chain.merged();
        let manifest = &merged;
        let platform = current_platform_key();
        let redactor = manifest_redactor(manifest, &platform, None);
        let deps = manifest.get_effective_packages(&platform, None);

        let mut planned = Vec::new();
        for dep in &deps {
            if let Some(filter) = &packages {
                if !filter.iter().any(|name| name == dep.name()) {
                    continue;
                }
            }
            if !dep.supports_platform(&platform) || dep.is_optional() {
                continue;
            }
            // Updates always re-resolve (ignore the lock); the manifest's own
            // exact pin still applies unless bumping.
            let version = if bump {
                None
            } else {
                dep.version().filter(|v| is_exact_version(v))
            };
            let mut spec = String::new();
            if let Some(provider) = dep.provider() {
                spec.push_str(provider);
                spec.push(':');
            }
            spec.push_str(dep.name());
            if let Some(version) = version {
                spec.push('@');
                spec.push_str(version);
            }
            planned.push(spec);
        }

        if planned.is_empty() {
            return Ok(UpdateOutcome {
                report: ApplyReport {
                    planned,
                    ..ApplyReport::empty(false)
                },
                bumped_files: Vec::new(),
            });
        }

        // pre_update hooks run BEFORE the batch — per layer, parent→child; a
        // non-downgraded failure aborts the update entirely (nothing is touched).
        let mut hook_outcomes = Vec::new();
        if !manifest.hooks.pre_update.is_empty() {
            let (outcomes, failure) =
                run_chain_hooks(chain, pre_update_hooks, &[], &platform, &redactor).await;
            hook_outcomes.extend(outcomes);
            if let Some(failure) = failure {
                return Ok(UpdateOutcome {
                    report: ApplyReport {
                        planned,
                        hook_outcomes,
                        hook_failure: Some(failure),
                        ..ApplyReport::empty(false)
                    },
                    bumped_files: Vec::new(),
                });
            }
        }

        let manager = BatchManager::new(self.registry.clone(), self.settings.clone());
        let result = manager.batch_update(Some(planned.clone()), |_| {}).await?;

        let mut bumped_files: Vec<PathBuf> = Vec::new();
        for item in &result.successful {
            lock.lock_package(LockedPackage::new(
                &item.name,
                &item.version,
                &item.provider,
            ));
            if bump {
                // Rewrite exact pins to the realized version IN THE LAYER THAT
                // DEFINES THEM (nearest defining layer wins, matching the
                // effective-view precedence).
                for layer in chain.layers.iter_mut().rev() {
                    let mut layer_touched = false;
                    let mut layer_defines = false;
                    for dep in layer.manifest.packages.iter_mut() {
                        if !dep.name().eq_ignore_ascii_case(&item.name) {
                            continue;
                        }
                        layer_defines = true;
                        if let PackageDep::Detailed(detailed) = dep {
                            if detailed
                                .version
                                .as_deref()
                                .map(is_exact_version)
                                .unwrap_or(false)
                            {
                                detailed.version = Some(item.version.clone());
                                layer_touched = true;
                            }
                        }
                    }
                    if layer_touched && !bumped_files.contains(&layer.path) {
                        bumped_files.push(layer.path.clone());
                    }
                    if layer_defines {
                        break;
                    }
                }
            }
        }
        lock.update_hash();
        // Bump mutated layer pins — recompute the effective hash from the
        // mutated chain so the lock records what will be on disk.
        lock.set_config_hash(chain.merged().config_hash());

        // post_update hooks run after the lock reflects the realized
        // versions; a non-downgraded failure aborts (reported, lock kept).
        let mut hook_failure = None;
        if !manifest.hooks.post_update.is_empty() && !result.successful.is_empty() {
            let updated_specs: Vec<String> = result
                .successful
                .iter()
                .map(|item| format!("{}:{}@{}", item.provider, item.name, item.version))
                .collect();
            let (outcomes, failure) =
                run_chain_hooks(chain, post_update_hooks, &updated_specs, &platform, &redactor).await;
            hook_failure = failure;
            hook_outcomes.extend(outcomes);
        }

        Ok(UpdateOutcome {
            report: ApplyReport {
                planned,
                result: Some(result),
                environments_applied: Vec::new(),
                environment_errors: Vec::new(),
                environments_skipped: Vec::new(),
                trust_required: None,
                hook_outcomes,
                hook_failure,
                custom_installed: Vec::new(),
                custom_errors: Vec::new(),
                config_hash_matched: None,
                verifications: Vec::new(),
                frozen: false,
                lock_written: true,
                dry_run: false,
            },
            bumped_files,
        })
    }
}

/// Result of [`ManifestEngine::update`]: the apply-style report plus the layer
/// manifest files whose exact pins were rewritten by `--bump` (the caller
/// persists each one back to its own path).
#[derive(Debug)]
pub struct UpdateOutcome {
    pub report: ApplyReport,
    pub bumped_files: Vec<PathBuf>,
}

/// Evaluate trust for every chain layer with a security surface. Returns the
/// prompt for the NEAREST untrusted layer (the most actionable one), or `None`
/// when every layer may run. `default_trusted` covers single-layer global-
/// scope chains (authored locally in the app state dir, never prompted).
async fn evaluate_chain_trust(
    chain: &ManifestChain,
    default_trusted: bool,
) -> CogniaResult<Option<TrustPrompt>> {
    if !chain
        .layers
        .iter()
        .any(|layer| manifest_has_security_content(&layer.manifest))
    {
        return Ok(None);
    }
    let registry = TrustRegistry::load().await?;
    for layer in chain.layers.iter().rev() {
        if !manifest_has_security_content(&layer.manifest) {
            continue;
        }
        let canonical_path = canonical_manifest_path(&layer.path);
        match registry.evaluate(&canonical_path, &layer.manifest, default_trusted) {
            TrustStatus::Trusted => {}
            status => {
                return Ok(Some(TrustPrompt {
                    hooks_hash: manifest_security_hash(&layer.manifest),
                    commands: manifest_security_lines(&layer.manifest),
                    reason: match status {
                        TrustStatus::Changed => "changed".to_string(),
                        _ => "untrusted".to_string(),
                    },
                    manifest_path: canonical_path,
                }));
            }
        }
    }
    Ok(None)
}

/// Build the output redactor for a manifest's declared `redactions` globs,
/// seeded with the effective `[env]` values (raw declarations — resolved
/// values are additionally masked on the activation path).
fn manifest_redactor(
    manifest: &Manifest,
    platform: &str,
    profile: Option<&str>,
) -> crate::core::redaction::Redactor {
    let env = manifest.get_effective_env(platform, profile);
    let pairs: Vec<(String, String)> = env
        .vars
        .iter()
        .filter_map(|(key, value)| {
            value.as_str().map(|v| (key.clone(), v.to_string()))
        })
        .collect();
    crate::core::redaction::Redactor::new(
        &manifest.redactions,
        pairs.iter().map(|(k, v)| (k.as_str(), v.as_str())),
    )
}

fn post_install_hooks(manifest: &Manifest) -> &[HookCommand] {
    &manifest.hooks.post_install
}

fn pre_update_hooks(manifest: &Manifest) -> &[HookCommand] {
    &manifest.hooks.pre_update
}

fn post_update_hooks(manifest: &Manifest) -> &[HookCommand] {
    &manifest.hooks.post_update
}

/// Run one hook kind across every chain layer, parent→child, each hook with
/// its OWN layer's manifest path as context (cwd + `COGNIA_MANIFEST_PATH`).
/// Stops at the first non-downgraded failure.
async fn run_chain_hooks(
    chain: &ManifestChain,
    select: fn(&Manifest) -> &[HookCommand],
    installed_specs: &[String],
    platform: &str,
    redactor: &crate::core::redaction::Redactor,
) -> (Vec<HookOutcome>, Option<String>) {
    let mut outcomes = Vec::new();
    for layer in &chain.layers {
        let hooks = select(&layer.manifest);
        if hooks.is_empty() {
            continue;
        }
        let report = run_hooks(
            hooks,
            &HookContext {
                manifest_path: &layer.path,
                installed_specs,
                platform,
                extra_env: &HashMap::new(),
                redactor,
            },
        )
        .await;
        let failure = report.failure_summary();
        outcomes.extend(report.outcomes);
        if failure.is_some() {
            return (outcomes, failure);
        }
    }
    (outcomes, None)
}

/// GitHub provider configured the same way the registry configures it
/// (settings token, env fallback).
fn github_provider_from_settings(
    settings: &Settings,
) -> crate::provider::github::GitHubProvider {
    let token = settings
        .providers
        .get("github")
        .and_then(|ps| ps.extra.get("token"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    crate::provider::github::GitHubProvider::new().with_token(token)
}

// ---------------------------------------------------------------------------
// Classic JSON export <-> manifest converters (lossless for the legacy
// ExportedPackageList shape: packages[{name,version,provider}] + bookmarks)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportedPackageEntry {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedPackageList {
    pub version: String,
    pub exported_at: String,
    pub packages: Vec<ExportedPackageEntry>,
    #[serde(default)]
    pub bookmarks: Vec<String>,
}

pub fn exported_list_to_manifest(list: &ExportedPackageList) -> Manifest {
    let mut manifest = Manifest::default();
    for entry in &list.packages {
        manifest.packages.push(PackageDep::Detailed(DetailedPackageDep {
            name: entry.name.clone(),
            version: entry.version.clone(),
            provider: entry.provider.clone(),
            optional: false,
            platforms: Vec::new(),
        }));
    }
    manifest.meta = ManifestMeta {
        bookmarks: list.bookmarks.clone(),
    };
    manifest
}

pub fn manifest_to_exported_list(manifest: &Manifest, exported_at: &str) -> ExportedPackageList {
    ExportedPackageList {
        version: "1.0".to_string(),
        exported_at: exported_at.to_string(),
        packages: manifest
            .packages
            .iter()
            .map(|dep| ExportedPackageEntry {
                name: dep.name().to_string(),
                version: dep.version().map(str::to_string),
                provider: dep.provider().map(str::to_string),
            })
            .collect(),
        bookmarks: manifest.meta.bookmarks.clone(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pin_scope_defaults_to_global_and_deserializes() {
        // Back-compat: an apply payload without pin_scope stays Global.
        let opts: ApplyOptions = serde_json::from_str("{}").unwrap();
        assert_eq!(opts.pin_scope, PinScope::Global);
        assert_eq!(PinScope::default(), PinScope::Global);

        let local: ApplyOptions =
            serde_json::from_str(r#"{"pin_scope":"local"}"#).unwrap();
        assert_eq!(local.pin_scope, PinScope::Local);
    }

    #[test]
    fn dep_spec_string_respects_lock_unless_updating() {
        let dep = PackageDep::Detailed(DetailedPackageDep {
            name: "typescript".to_string(),
            version: Some("^5.0.0".to_string()),
            provider: Some("npm".to_string()),
            optional: false,
            platforms: Vec::new(),
        });
        let locked = LockedPackage::new("typescript", "5.4.5", "npm");

        // Locked version wins by default (cargo build semantics)
        assert_eq!(
            dep_spec_string(&dep, Some(&locked), false),
            "npm:typescript@5.4.5"
        );
        // Update ignores the lock; the range constraint is not installable
        // as an exact pin, so the spec is unversioned (provider resolves latest)
        assert_eq!(dep_spec_string(&dep, Some(&locked), true), "npm:typescript");

        // Exact manifest pins survive updates
        let pinned = PackageDep::Detailed(DetailedPackageDep {
            name: "eslint".to_string(),
            version: Some("9.0.0".to_string()),
            provider: None,
            optional: false,
            platforms: Vec::new(),
        });
        assert_eq!(dep_spec_string(&pinned, None, true), "eslint@9.0.0");
    }

    #[test]
    fn is_exact_version_classification() {
        assert!(is_exact_version("1.2.3"));
        assert!(is_exact_version("v1.2.3"));
        assert!(!is_exact_version("^1.2.3"));
        assert!(!is_exact_version("~1.2"));
        assert!(!is_exact_version(">=1.0"));
        assert!(!is_exact_version("1.2.*"));
        assert!(!is_exact_version("latest"));
        assert!(!is_exact_version(""));
    }

    #[test]
    fn version_satisfies_constraints_and_falls_back_to_string_eq() {
        assert!(version_satisfies(">=1.0.0", "1.2.3"));
        assert!(!version_satisfies(">=2.0.0", "1.2.3"));
        assert!(version_satisfies("1.2.3", "1.2.3"));
        // Unparseable installed version -> exact string comparison
        assert!(version_satisfies("nightly", "nightly"));
        assert!(!version_satisfies("nightly", "stable"));
    }

    #[test]
    fn exported_list_roundtrips_through_manifest() {
        let list = ExportedPackageList {
            version: "1.0".to_string(),
            exported_at: "2026-06-06T00:00:00Z".to_string(),
            packages: vec![
                ExportedPackageEntry {
                    name: "typescript".to_string(),
                    version: Some("5.4.5".to_string()),
                    provider: Some("npm".to_string()),
                },
                ExportedPackageEntry {
                    name: "ripgrep".to_string(),
                    version: None,
                    provider: None,
                },
            ],
            bookmarks: vec!["npm:typescript".to_string()],
        };

        let manifest = exported_list_to_manifest(&list);
        assert_eq!(manifest.packages.len(), 2);
        assert_eq!(manifest.meta.bookmarks, vec!["npm:typescript".to_string()]);

        let roundtrip = manifest_to_exported_list(&manifest, &list.exported_at);
        assert_eq!(roundtrip.packages.len(), 2);
        assert_eq!(roundtrip.packages[0].name, "typescript");
        assert_eq!(roundtrip.packages[0].version, Some("5.4.5".to_string()));
        assert_eq!(roundtrip.packages[0].provider, Some("npm".to_string()));
        assert_eq!(roundtrip.packages[1].version, None);
        assert_eq!(roundtrip.bookmarks, vec!["npm:typescript".to_string()]);
    }

    #[test]
    fn frozen_preflight_decision_table() {
        let missing: Vec<String> = Vec::new();
        let one_missing = vec!["typescript".to_string()];

        // Non-frozen: never errors, only reports the hash comparison.
        assert_eq!(
            evaluate_frozen_preflight(false, false, false, None, "h", &one_missing),
            Ok(None)
        );
        assert_eq!(
            evaluate_frozen_preflight(false, false, true, Some("h"), "h", &missing),
            Ok(Some(true))
        );
        assert_eq!(
            evaluate_frozen_preflight(false, true, true, Some("old"), "new", &missing),
            Ok(Some(false))
        );

        // Frozen + update are mutually exclusive.
        assert!(evaluate_frozen_preflight(true, true, true, Some("h"), "h", &missing).is_err());

        // Frozen with a missing lockfile fails.
        assert!(
            evaluate_frozen_preflight(true, false, false, None, "h", &missing)
                .unwrap_err()
                .contains("missing")
        );

        // Frozen with a pre-v2 lock (no recorded hash) fails.
        assert!(
            evaluate_frozen_preflight(true, false, true, None, "h", &missing)
                .unwrap_err()
                .contains("no recorded config hash")
        );

        // Frozen with manifest drift fails.
        assert!(
            evaluate_frozen_preflight(true, false, true, Some("old"), "new", &missing)
                .unwrap_err()
                .contains("changed")
        );

        // Frozen with a package missing from the lock fails.
        assert!(
            evaluate_frozen_preflight(true, false, true, Some("h"), "h", &one_missing)
                .unwrap_err()
                .contains("typescript")
        );

        // Frozen happy path.
        assert_eq!(
            evaluate_frozen_preflight(true, false, true, Some("h"), "h", &missing),
            Ok(Some(true))
        );
    }

    #[tokio::test]
    async fn apply_with_untrusted_hooks_returns_prompt_without_side_effects() {
        use crate::config::manifest::{DetailedPackageDep, HookCommand, HooksConfig};

        let dir = tempfile::tempdir().unwrap();
        let manifest_path = dir.path().join("cognia.toml");

        let manifest = Manifest {
            packages: vec![PackageDep::Detailed(DetailedPackageDep {
                name: "typescript".to_string(),
                version: None,
                provider: Some("npm".to_string()),
                optional: false,
                platforms: Vec::new(),
            })],
            hooks: HooksConfig {
                post_install: vec![HookCommand {
                    run: "echo done".to_string(),
                    platforms: Vec::new(),
                    on_failure: None,
                }],
                ..Default::default()
            },
            ..Default::default()
        };

        let engine = ManifestEngine::new(
            Arc::new(RwLock::new(crate::provider::ProviderRegistry::new())),
            Settings::default(),
        );
        let mut lock = Lockfile::new();

        // Untrusted project manifest with hooks → prompt, no side effects.
        let chain = ManifestChain::single(
            manifest_path.clone(),
            crate::config::manifest::ManifestLayerKind::Project,
            manifest.clone(),
        );
        let report = engine
            .apply(&chain, &mut lock, ApplyOptions::default(), false, false)
            .await
            .unwrap();
        let prompt = report.trust_required.expect("trust prompt expected");
        assert_eq!(prompt.reason, "untrusted");
        assert_eq!(prompt.commands, vec!["post_install: echo done".to_string()]);
        assert!(report.planned.is_empty());
        assert!(!report.lock_written);
        assert!(lock.packages.is_empty());

        // Dry runs stay available without a grant (hooks never execute).
        let dry = engine
            .apply(
                &chain,
                &mut lock,
                ApplyOptions {
                    dry_run: true,
                    ..Default::default()
                },
                false,
                false,
            )
            .await
            .unwrap();
        assert!(dry.trust_required.is_none());
        assert!(dry.dry_run);

        // Global-scope manifests are default-trusted: no prompt. (Hooks-only
        // manifest so the test never reaches provider installs.)
        let hooks_only = Manifest {
            hooks: manifest.hooks.clone(),
            ..Default::default()
        };
        let global_chain = ManifestChain::single(
            manifest_path.clone(),
            crate::config::manifest::ManifestLayerKind::Project,
            hooks_only,
        );
        let trusted = engine
            .apply(&global_chain, &mut lock, ApplyOptions::default(), true, false)
            .await
            .unwrap();
        assert!(trusted.trust_required.is_none());
    }

    #[tokio::test]
    async fn apply_prompts_for_nearest_untrusted_chain_layer() {
        use crate::config::manifest::{
            EnvConfig, EnvVar, HookCommand, HooksConfig, ManifestLayer, ManifestLayerKind,
        };
        use indexmap::IndexMap;

        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("root");
        let child = root.join("app");

        // Ancestor layer with hooks; child layer with an [env] surface. Both
        // untrusted — the prompt must reference the NEAREST (child) layer.
        let ancestor = Manifest {
            hooks: HooksConfig {
                post_install: vec![HookCommand {
                    run: "echo ancestor".to_string(),
                    platforms: Vec::new(),
                    on_failure: None,
                }],
                ..Default::default()
            },
            ..Default::default()
        };
        let child_manifest = Manifest {
            env: EnvConfig {
                vars: IndexMap::from([("FOO".to_string(), EnvVar::Set("bar".to_string()))]),
                ..Default::default()
            },
            ..Default::default()
        };

        let chain = ManifestChain {
            layers: vec![
                ManifestLayer {
                    path: root.join("cognia.toml"),
                    dir: root.clone(),
                    kind: ManifestLayerKind::Project,
                    manifest: ancestor,
                },
                ManifestLayer {
                    path: child.join("cognia.toml"),
                    dir: child.clone(),
                    kind: ManifestLayerKind::Project,
                    manifest: child_manifest,
                },
            ],
            errors: Vec::new(),
        };

        let engine = ManifestEngine::new(
            Arc::new(RwLock::new(crate::provider::ProviderRegistry::new())),
            Settings::default(),
        );
        let mut lock = Lockfile::new();
        let report = engine
            .apply(&chain, &mut lock, ApplyOptions::default(), false, false)
            .await
            .unwrap();
        let prompt = report.trust_required.expect("trust prompt expected");
        assert!(
            prompt.manifest_path.ends_with("cognia.toml")
                && prompt.manifest_path.contains("app"),
            "prompt should reference the nearest untrusted layer, got {}",
            prompt.manifest_path
        );
        assert!(!report.lock_written);
    }

    #[test]
    fn chain_merged_config_hash_matches_single_manifest_hash() {
        use crate::config::manifest::ManifestLayerKind;

        // Single-layer chains must hash identically to the raw manifest so
        // pre-chain lockfiles stay valid (no spurious frozen drift).
        let manifest = Manifest {
            environments: HashMap::from([(
                "node".to_string(),
                crate::config::manifest::EnvironmentSpec {
                    version: "20".to_string(),
                    provider: None,
                    components: Vec::new(),
                    targets: Vec::new(),
                },
            )]),
            ..Default::default()
        };
        let chain = ManifestChain::single(
            PathBuf::from("/p/cognia.toml"),
            ManifestLayerKind::Project,
            manifest.clone(),
        );
        assert_eq!(chain.merged().config_hash(), manifest.config_hash());
    }

    #[test]
    fn manifest_scope_serde_shapes() {
        let project: ManifestScope =
            serde_json::from_str(r#"{"kind":"project","dir":"D:/work"}"#).unwrap();
        assert!(matches!(project, ManifestScope::Project { .. }));
        let global: ManifestScope = serde_json::from_str(r#"{"kind":"global"}"#).unwrap();
        assert!(matches!(global, ManifestScope::Global));
        let custom: ManifestScope =
            serde_json::from_str(r#"{"kind":"custom","manifest_path":"/x/cognia.toml"}"#).unwrap();
        assert!(matches!(custom, ManifestScope::Custom { .. }));
    }
}
