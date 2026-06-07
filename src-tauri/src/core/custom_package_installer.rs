//! Installer for manifest `[[custom_packages]]` entries (GitHub release or
//! direct-URL artifacts).
//!
//! Resolution & install flow (mise `github:` backend model):
//!
//! 1. Resolve the release: `source.github = "owner/repo"` + `version` (tag,
//!    `v`-prefix tolerant) or the latest release. `source.url` skips the
//!    release lookup and downloads directly.
//! 2. Select the asset: an explicit `source.asset_pattern` (with `{version}`,
//!    `{tag}`, `{os}`, `{arch}` template variables and `*` wildcards) wins;
//!    otherwise the shared [`AssetPicker`] scoring (OS > arch > libc >
//!    extension, checksum/signature files excluded) picks automatically.
//! 3. Download to `<cognia>/packages/<name>/<version>/` (same convention as
//!    the github provider).
//! 4. Verify: manifest-declared sha256/sha512 first; else auto-discover a
//!    `SHASUMS`-style sibling asset in the release; else record a locally
//!    computed sha256 (`ChecksumSource::Computed`, unverified but pinned for
//!    future installs). A mismatch is ALWAYS a hard failure.
//! 5. Extract archives in place and resolve declared `binaries` inside the
//!    install dir; each is registered as a shim.
//!
//! `post_install` commands are NOT run here — the engine routes them through
//! `core/manifest_hooks` so the trust gate and failure semantics apply
//! uniformly.

use crate::config::lockfile::{ChecksumInfo, ChecksumSource, LockedSource};
use crate::config::manifest::CustomPackageDep;
use crate::core::installer::extract_archive;
use crate::core::shim::{ShimConfig, ShimManager};
use crate::download::AssetPicker;
use crate::error::{CogniaError, CogniaResult};
use crate::platform::env::{Architecture, Platform};
use crate::platform::fs;
use crate::provider::github::{GitHubAsset, GitHubProvider, GitHubRelease};
use serde::Serialize;
use std::path::{Path, PathBuf};

/// Result of installing one custom package — everything the engine needs to
/// write the lock entry and report.
#[derive(Debug, Clone, Serialize)]
pub struct CustomInstallOutcome {
    pub name: String,
    /// Resolved version (release tag, or the manifest version for raw URLs).
    pub version: String,
    pub install_path: PathBuf,
    pub artifact_name: String,
    pub artifact_url: String,
    pub checksum: Option<ChecksumInfo>,
    pub checksum_source: Option<ChecksumSource>,
    /// True when the artifact hash was verified against a declared or
    /// release-published checksum (not merely computed locally).
    pub verified: bool,
    pub source: LockedSource,
    /// Shim paths registered for the declared binaries.
    pub shims: Vec<PathBuf>,
    /// Declared binaries that could not be located after extraction.
    pub missing_binaries: Vec<String>,
}

fn platform_token(platform: Platform) -> &'static str {
    match platform {
        Platform::Windows => "windows",
        Platform::MacOS => "darwin",
        Platform::Linux => "linux",
        _ => "unknown",
    }
}

fn arch_token(arch: Architecture) -> &'static str {
    match arch {
        Architecture::X86_64 => "x86_64",
        Architecture::Aarch64 => "aarch64",
        Architecture::X86 => "x86",
        _ => "unknown",
    }
}

/// Expand `{version}` / `{tag}` / `{os}` / `{arch}` template variables.
/// `{version}` is the tag without a leading `v`; `{tag}` is the raw tag.
pub fn expand_asset_pattern(
    pattern: &str,
    tag: &str,
    platform: Platform,
    arch: Architecture,
) -> String {
    let version = tag.strip_prefix('v').unwrap_or(tag);
    pattern
        .replace("{version}", version)
        .replace("{tag}", tag)
        .replace("{os}", platform_token(platform))
        .replace("{arch}", arch_token(arch))
}

/// Simple `*` glob match (case-insensitive), anchored at both ends.
pub fn wildcard_matches(pattern: &str, value: &str) -> bool {
    let pattern = pattern.to_lowercase();
    let value = value.to_lowercase();
    let segments: Vec<&str> = pattern.split('*').collect();
    if segments.len() == 1 {
        return pattern == value;
    }

    let mut position = 0usize;
    for (index, segment) in segments.iter().enumerate() {
        if segment.is_empty() {
            continue;
        }
        if index == 0 {
            if !value.starts_with(segment) {
                return false;
            }
            position = segment.len();
        } else if index == segments.len() - 1 {
            return value.len() >= position && value[position..].ends_with(segment);
        } else {
            match value[position..].find(segment) {
                Some(found) => position += found + segment.len(),
                None => return false,
            }
        }
    }
    // Pattern ends with '*'.
    true
}

/// Parse a SHASUMS-style file (`<hex>  <name>` or `<hex> *<name>` lines, or a
/// bare hash for single-file `.sha256` companions) and extract the hash for
/// `file_name`.
pub fn parse_shasums(content: &str, file_name: &str) -> Option<String> {
    let mut bare_hash: Option<String> = None;
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let mut parts = line.split_whitespace();
        let hash = parts.next()?.trim().to_string();
        if !hash.chars().all(|c| c.is_ascii_hexdigit()) {
            continue;
        }
        match parts.next() {
            Some(name) => {
                let name = name.trim_start_matches('*');
                if name.eq_ignore_ascii_case(file_name)
                    || Path::new(name)
                        .file_name()
                        .map(|n| n.to_string_lossy().eq_ignore_ascii_case(file_name))
                        .unwrap_or(false)
                {
                    return Some(hash.to_lowercase());
                }
            }
            // A bare hash only counts when the whole file is a single line
            // (asset-specific `.sha256` companion).
            None if bare_hash.is_none() => bare_hash = Some(hash.to_lowercase()),
            None => bare_hash = None,
        }
    }
    bare_hash
}

/// Candidate checksum-file asset names for `asset_name` in a release.
fn checksum_asset_candidates(asset_name: &str) -> Vec<String> {
    vec![
        format!("{}.sha256", asset_name).to_lowercase(),
        format!("{}.sha256sum", asset_name).to_lowercase(),
        "shasums".to_string(),
        "shasums256".to_string(),
        "shasums256.txt".to_string(),
        "sha256sums".to_string(),
        "sha256sums.txt".to_string(),
        "sha256sum.txt".to_string(),
        "checksums.txt".to_string(),
        "checksums.sha256".to_string(),
    ]
}

/// Find the checksum-file sibling of `asset_name` in a release's asset list
/// (also reused by the github provider's own install verification).
pub fn find_checksum_asset<'a>(
    assets: &'a [GitHubAsset],
    asset_name: &str,
) -> Option<&'a GitHubAsset> {
    let candidates = checksum_asset_candidates(asset_name);
    assets
        .iter()
        .find(|asset| candidates.contains(&asset.name.to_lowercase()))
}

fn is_archive(name: &str) -> bool {
    let lower = name.to_lowercase();
    [
        ".zip", ".tar.gz", ".tgz", ".tar.xz", ".txz", ".tar.bz2", ".tar.zst", ".tar", ".7z",
    ]
    .iter()
    .any(|ext| lower.ends_with(ext))
}

/// Locate a declared binary inside the install dir (recursive). Windows also
/// matches `.exe` / `.cmd` / `.bat` companions.
fn locate_binary(install_dir: &Path, binary: &str) -> Option<PathBuf> {
    let mut names = vec![binary.to_lowercase()];
    if cfg!(windows) {
        for ext in ["exe", "cmd", "bat"] {
            names.push(format!("{}.{}", binary.to_lowercase(), ext));
        }
    }
    walkdir::WalkDir::new(install_dir)
        .max_depth(4)
        .into_iter()
        .filter_map(|entry| entry.ok())
        .filter(|entry| entry.file_type().is_file())
        .find(|entry| {
            let file_name = entry.file_name().to_string_lossy().to_lowercase();
            names.contains(&file_name)
        })
        .map(|entry| entry.into_path())
}

pub struct CustomInstallContext<'a> {
    pub github: &'a GitHubProvider,
    pub platform: Platform,
    pub arch: Architecture,
    /// Root dir for the shim manager (settings.get_root_dir()).
    pub shim_base_dir: PathBuf,
}

/// Install one custom package. Hard-fails on checksum mismatch; never runs
/// post_install commands (the engine owns hook execution).
pub async fn install_custom_package(
    dep: &CustomPackageDep,
    ctx: &CustomInstallContext<'_>,
) -> CogniaResult<CustomInstallOutcome> {
    let (version, artifact_name, artifact_url, release_assets, source) =
        resolve_artifact(dep, ctx).await?;

    let install_dir = fs::get_cognia_dir()
        .ok_or_else(|| CogniaError::Config("Could not determine cognia dir".into()))?
        .join("packages")
        .join(&dep.name)
        .join(&version);
    fs::create_dir_all(&install_dir).await?;

    let artifact_path = install_dir.join(&artifact_name);
    let client = crate::platform::network::HttpClient::new();
    client
        .download(
            &artifact_url,
            &artifact_path,
            None::<fn(crate::platform::network::DownloadProgress)>,
        )
        .await
        .map_err(|e| CogniaError::Network(format!("download {}: {}", artifact_url, e)))?;

    // ── Checksum chain: declared → release-published → computed ──
    let actual_sha256 = fs::calculate_checksum(&artifact_path, "sha256")
        .await
        .map_err(|e| {
            CogniaError::Internal(format!("checksum {}: {}", artifact_path.display(), e))
        })?
        .to_lowercase();

    let mut verified = false;
    let mut checksum_source = ChecksumSource::Computed;
    let mut checksum = ChecksumInfo {
        sha256: Some(actual_sha256.clone()),
        sha512: None,
    };

    if let Some(declared) = &dep.checksum {
        if let Some(expected) = declared.sha256.as_deref() {
            let expected = expected.trim().to_lowercase();
            if expected != actual_sha256 {
                return Err(CogniaError::ChecksumMismatch {
                    expected,
                    actual: actual_sha256,
                });
            }
            verified = true;
            checksum_source = ChecksumSource::Provider;
        } else if let Some(expected) = declared.sha512.as_deref() {
            let actual_sha512 = fs::calculate_checksum(&artifact_path, "sha512")
                .await
                .map_err(|e| {
                    CogniaError::Internal(format!("checksum {}: {}", artifact_path.display(), e))
                })?
                .to_lowercase();
            let expected = expected.trim().to_lowercase();
            if expected != actual_sha512 {
                return Err(CogniaError::ChecksumMismatch {
                    expected,
                    actual: actual_sha512,
                });
            }
            verified = true;
            checksum_source = ChecksumSource::Provider;
            checksum.sha512 = Some(actual_sha512);
        }
    }

    if !verified {
        if let Some(checksum_asset) = find_checksum_asset(&release_assets, &artifact_name) {
            match client.get(&checksum_asset.browser_download_url).await {
                Ok(response) => match response.text().await {
                    Ok(content) => {
                        if let Some(expected) = parse_shasums(&content, &artifact_name) {
                            if expected != actual_sha256 {
                                return Err(CogniaError::ChecksumMismatch {
                                    expected,
                                    actual: actual_sha256,
                                });
                            }
                            verified = true;
                            checksum_source = ChecksumSource::Artifact;
                        }
                    }
                    Err(e) => log::warn!(
                        "Could not read checksum asset {}: {}",
                        checksum_asset.name,
                        e
                    ),
                },
                Err(e) => log::warn!(
                    "Could not fetch checksum asset {}: {}",
                    checksum_asset.name,
                    e
                ),
            }
        }
    }

    if !verified {
        log::info!(
            "No verifiable checksum for custom package {}; recording locally computed sha256",
            dep.name
        );
    }

    // ── Extract archives in place ──
    if is_archive(&artifact_name) {
        extract_archive(&artifact_path, &install_dir).await?;
    }

    // ── Register declared binaries as shims ──
    let mut shims = Vec::new();
    let mut missing_binaries = Vec::new();
    if !dep.binaries.is_empty() {
        let mut shim_manager = ShimManager::new(&ctx.shim_base_dir).await?;
        for binary in &dep.binaries {
            match locate_binary(&install_dir, binary) {
                Some(target_path) => {
                    let shim_path = shim_manager
                        .create_shim(ShimConfig {
                            env_type: "custom_package".to_string(),
                            binary_name: binary.clone(),
                            version: Some(version.clone()),
                            target_path,
                        })
                        .await?;
                    shims.push(shim_path);
                }
                None => missing_binaries.push(binary.clone()),
            }
        }
    }

    Ok(CustomInstallOutcome {
        name: dep.name.clone(),
        version,
        install_path: install_dir,
        artifact_name,
        artifact_url,
        checksum: Some(checksum),
        checksum_source: Some(checksum_source),
        verified,
        source,
        shims,
        missing_binaries,
    })
}

/// Resolve the (version, asset name, download url, sibling assets, lock
/// source) for a custom package dep.
async fn resolve_artifact(
    dep: &CustomPackageDep,
    ctx: &CustomInstallContext<'_>,
) -> CogniaResult<(String, String, String, Vec<GitHubAsset>, LockedSource)> {
    if let Some(repo) = dep.source.github.as_deref() {
        let release: GitHubRelease = match dep.version.as_deref() {
            Some(version) => {
                // Tag lookup is v-prefix tolerant (same as the github provider).
                let candidates = if let Some(stripped) = version.strip_prefix('v') {
                    vec![version.to_string(), stripped.to_string()]
                } else {
                    vec![format!("v{}", version), version.to_string()]
                };
                let mut found = None;
                let mut last_err =
                    CogniaError::Provider(format!("No release matching '{}' found", version));
                for tag in &candidates {
                    match ctx.github.get_release_by_tag(repo, tag).await {
                        Ok(release) => {
                            found = Some(release);
                            break;
                        }
                        Err(err) => last_err = err,
                    }
                }
                found.ok_or(last_err)?
            }
            None => ctx.github.get_latest_release(repo).await?,
        };

        let asset = match dep.source.asset_pattern.as_deref() {
            Some(pattern) => {
                let expanded =
                    expand_asset_pattern(pattern, &release.tag_name, ctx.platform, ctx.arch);
                release
                    .assets
                    .iter()
                    .find(|asset| wildcard_matches(&expanded, &asset.name))
                    .ok_or_else(|| {
                        CogniaError::Provider(format!(
                            "no release asset matches pattern '{}' (expanded: '{}')",
                            pattern, expanded
                        ))
                    })?
            }
            None => AssetPicker::new(ctx.platform, ctx.arch)
                .pick_best(&release.assets)
                .ok_or_else(|| {
                    CogniaError::PlatformNotSupported(format!(
                        "no compatible release asset for {} on {}/{}",
                        dep.name,
                        platform_token(ctx.platform),
                        arch_token(ctx.arch)
                    ))
                })?,
        };

        Ok((
            release.tag_name.clone(),
            asset.name.clone(),
            asset.browser_download_url.clone(),
            release.assets.clone(),
            LockedSource {
                github: Some(repo.to_string()),
                tag: Some(release.tag_name.clone()),
                url: Some(asset.browser_download_url.clone()),
            },
        ))
    } else if let Some(url) = dep.source.url.as_deref() {
        let version = dep
            .version
            .clone()
            .unwrap_or_else(|| "latest".to_string());
        let expanded_url = expand_asset_pattern(url, &version, ctx.platform, ctx.arch);
        let artifact_name = expanded_url
            .rsplit('/')
            .next()
            .filter(|name| !name.is_empty())
            .unwrap_or(&dep.name)
            .to_string();
        Ok((
            version,
            artifact_name,
            expanded_url.clone(),
            Vec::new(),
            LockedSource {
                github: None,
                tag: None,
                url: Some(expanded_url),
            },
        ))
    } else {
        Err(CogniaError::Config(format!(
            "custom package '{}' declares neither source.github nor source.url",
            dep.name
        )))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pattern_expansion_covers_all_variables() {
        let expanded = expand_asset_pattern(
            "tool-{version}-{os}-{arch}.tar.gz",
            "v1.2.3",
            Platform::Linux,
            Architecture::X86_64,
        );
        assert_eq!(expanded, "tool-1.2.3-linux-x86_64.tar.gz");

        let raw_tag = expand_asset_pattern("{tag}.zip", "v1.2.3", Platform::Windows, Architecture::Aarch64);
        assert_eq!(raw_tag, "v1.2.3.zip");
    }

    #[test]
    fn wildcard_matching_semantics() {
        assert!(wildcard_matches("tool-*-win64.zip", "tool-1.2.3-win64.zip"));
        assert!(wildcard_matches("Tool-*.ZIP", "tool-1.2.3.zip"));
        assert!(wildcard_matches("*", "anything"));
        assert!(wildcard_matches("tool-*", "tool-abc"));
        assert!(wildcard_matches("*-win64.zip", "tool-win64.zip"));
        assert!(!wildcard_matches("tool-*-win64.zip", "tool-1.2.3-linux.tar.gz"));
        assert!(!wildcard_matches("exact.zip", "other.zip"));
        assert!(wildcard_matches("exact.zip", "EXACT.zip"));
    }

    #[test]
    fn shasums_parsing_variants() {
        let multi = "\
abc123def456 tool-linux.tar.gz
0123456789abcdef *tool-win64.zip
deadbeef dist/tool-macos.tar.gz
";
        assert_eq!(
            parse_shasums(multi, "tool-win64.zip"),
            Some("0123456789abcdef".to_string())
        );
        // Path-prefixed entries match on file name.
        assert_eq!(
            parse_shasums(multi, "tool-macos.tar.gz"),
            Some("deadbeef".to_string())
        );
        assert_eq!(parse_shasums(multi, "absent.zip"), None);

        // Bare single-line hash (asset-specific .sha256 companion).
        assert_eq!(
            parse_shasums("cafebabe\n", "tool-win64.zip"),
            Some("cafebabe".to_string())
        );
        // Multiple bare lines are ambiguous -> rejected.
        assert_eq!(parse_shasums("cafebabe\ndeadbeef\n", "x"), None);
        // Non-hex first column is ignored.
        assert_eq!(parse_shasums("not-a-hash tool.zip\n", "tool.zip"), None);
    }

    #[test]
    fn checksum_candidates_and_archive_detection() {
        let assets = vec![
            GitHubAsset {
                id: 1,
                name: "tool-win64.zip".to_string(),
                size: 10,
                browser_download_url: "https://example.com/tool-win64.zip".to_string(),
                content_type: None,
                download_count: None,
            },
            GitHubAsset {
                id: 2,
                name: "SHA256SUMS.txt".to_string(),
                size: 1,
                browser_download_url: "https://example.com/sums".to_string(),
                content_type: None,
                download_count: None,
            },
        ];
        let found = find_checksum_asset(&assets, "tool-win64.zip").unwrap();
        assert_eq!(found.id, 2);

        assert!(is_archive("a.tar.gz"));
        assert!(is_archive("a.ZIP"));
        assert!(is_archive("a.7z"));
        assert!(!is_archive("a.exe"));
        assert!(!is_archive("binary"));
    }

    #[test]
    fn locate_binary_searches_recursively() {
        let dir = tempfile::tempdir().unwrap();
        let nested = dir.path().join("bin");
        std::fs::create_dir_all(&nested).unwrap();
        let file_name = if cfg!(windows) { "mytool.exe" } else { "mytool" };
        std::fs::write(nested.join(file_name), b"bin").unwrap();

        let found = locate_binary(dir.path(), "mytool").expect("binary should be found");
        assert!(found.ends_with(Path::new("bin").join(file_name)));
        assert!(locate_binary(dir.path(), "absent").is_none());
    }
}
