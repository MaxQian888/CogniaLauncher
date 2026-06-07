//! Lockfile verification — the honest tiered model.
//!
//! Not every install path can be verified the same way; CogniaLauncher
//! never pretends otherwise:
//!
//! - **Tier A — artifacts we download ourselves** (manifest
//!   `custom_packages`, github/direct-URL artifacts): the bytes pass through
//!   us, so sha256 is computed and compared against the lock. A mismatch is
//!   ALWAYS a hard failure (frozen or not).
//! - **Tier B — provider-mediated installs** (npm / pip / apt / scoop / …):
//!   the provider's own CLI fetches and installs; the artifact never passes
//!   through us. Enforcement is **version pinning**: the realized version
//!   must equal the locked version. `checksum` stays empty — recording one
//!   we could not verify would be a lie.
//! - **Tier C — registry-API checksums** (`ChecksumSource::Api/Provider`):
//!   provenance is recorded when a provider exposes it, but since we do not
//!   control the install bytes, enforcement is Tier B (version pinning).
//!
//! Regular github-provider installs are Tier A too:
//! `InstallRequest.expected_checksum` (caller-supplied, hard-fail on
//! mismatch) with automatic SHASUMS sibling-asset discovery as the fallback
//! — see `provider/github.rs::install`. Lock-driven checksum threading
//! through the string-spec BatchManager path remains future work (specs
//! cannot carry checksums today).

use crate::config::lockfile::{ChecksumInfo, LockedPackage};
use crate::error::{CogniaError, CogniaResult};
use crate::platform::fs;
use serde::Serialize;
use std::path::Path;

/// How an entry was (or could not be) verified.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum VerificationKind {
    /// Tier A: artifact bytes hashed and compared against the lock.
    ChecksumVerified,
    /// Tier B/C: realized version compared against the locked version.
    VersionPinned,
    /// No checksum obtainable for this provider — version pinning only.
    ChecksumMissing,
    /// Entry not in the lock (only possible outside frozen mode).
    Skipped,
}

/// One verification result, surfaced in the apply report.
#[derive(Debug, Clone, Serialize)]
pub struct VerificationEntry {
    pub name: String,
    pub provider: Option<String>,
    pub expected_version: Option<String>,
    pub actual_version: Option<String>,
    pub expected_sha256: Option<String>,
    pub actual_sha256: Option<String>,
    pub kind: VerificationKind,
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

/// Tier B: compare a realized install against its locked version.
pub fn verify_version_pin(locked: &LockedPackage, realized_version: &str) -> VerificationEntry {
    let ok = locked.version == realized_version;
    VerificationEntry {
        name: locked.name.clone(),
        provider: Some(locked.provider.clone()),
        expected_version: Some(locked.version.clone()),
        actual_version: Some(realized_version.to_string()),
        expected_sha256: None,
        actual_sha256: None,
        kind: if locked.checksum.is_some() {
            VerificationKind::VersionPinned
        } else {
            VerificationKind::ChecksumMissing
        },
        ok,
        reason: (!ok).then(|| {
            format!(
                "locked {} but provider realized {}",
                locked.version, realized_version
            )
        }),
    }
}

/// Tier A: hash an on-disk artifact and compare against an expected checksum.
/// A mismatch is a hard error (never downgraded).
pub async fn verify_artifact_checksum(
    path: &Path,
    expected: &ChecksumInfo,
) -> CogniaResult<bool> {
    if let Some(expected_sha256) = expected.sha256.as_deref() {
        let actual = fs::calculate_checksum(path, "sha256")
            .await
            .map_err(|e| CogniaError::Internal(format!("checksum {}: {}", path.display(), e)))?
            .to_lowercase();
        let expected_norm = expected_sha256.trim().to_lowercase();
        if actual != expected_norm {
            return Err(CogniaError::ChecksumMismatch {
                expected: expected_norm,
                actual,
            });
        }
        return Ok(true);
    }
    if let Some(expected_sha512) = expected.sha512.as_deref() {
        let actual = fs::calculate_checksum(path, "sha512")
            .await
            .map_err(|e| CogniaError::Internal(format!("checksum {}: {}", path.display(), e)))?
            .to_lowercase();
        let expected_norm = expected_sha512.trim().to_lowercase();
        if actual != expected_norm {
            return Err(CogniaError::ChecksumMismatch {
                expected: expected_norm,
                actual,
            });
        }
        return Ok(true);
    }
    // No checksum recorded — nothing verifiable (caller records honestly).
    Ok(false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use sha2::{Digest, Sha256};

    #[test]
    fn version_pin_match_and_mismatch() {
        let locked = LockedPackage::new("typescript", "5.4.5", "npm");

        let ok = verify_version_pin(&locked, "5.4.5");
        assert!(ok.ok);
        assert_eq!(ok.kind, VerificationKind::ChecksumMissing);
        assert!(ok.reason.is_none());

        let bad = verify_version_pin(&locked, "5.5.0");
        assert!(!bad.ok);
        assert!(bad.reason.as_deref().unwrap().contains("5.5.0"));

        // With a recorded checksum the kind reflects the better provenance.
        let with_checksum =
            LockedPackage::new("typescript", "5.4.5", "npm").with_checksum(Some("abc".into()));
        assert_eq!(
            verify_version_pin(&with_checksum, "5.4.5").kind,
            VerificationKind::VersionPinned
        );
    }

    #[tokio::test]
    async fn artifact_checksum_match_mismatch_and_absent() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("artifact.bin");
        tokio::fs::write(&path, b"hello world").await.unwrap();
        let good = hex::encode(Sha256::digest(b"hello world"));

        let verified = verify_artifact_checksum(
            &path,
            &ChecksumInfo {
                sha256: Some(good.to_uppercase()), // case-insensitive
                sha512: None,
            },
        )
        .await
        .unwrap();
        assert!(verified);

        let mismatch = verify_artifact_checksum(
            &path,
            &ChecksumInfo {
                sha256: Some("deadbeef".to_string()),
                sha512: None,
            },
        )
        .await;
        assert!(matches!(
            mismatch,
            Err(CogniaError::ChecksumMismatch { .. })
        ));

        // No checksum at all -> not verified, not an error.
        let absent = verify_artifact_checksum(
            &path,
            &ChecksumInfo {
                sha256: None,
                sha512: None,
            },
        )
        .await
        .unwrap();
        assert!(!absent);
    }
}
