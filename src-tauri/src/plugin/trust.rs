//! Publisher trust registry for plugin signature verification.
//!
//! Mirrors the atomic-write + corrupt-file-quarantine pattern of
//! `core/manifest_trust.rs`. Stores the set of Ed25519 public keys the user
//! trusts to sign third-party plugins, keyed by a publisher key id. The
//! first-party key is embedded in the binary and cannot be revoked from disk.
//!
//! SECURITY NOTE: `FIRST_PARTY_PUBLIC_KEY_HEX` below is a deterministic DEV/
//! placeholder key (seed `0x2a * 32`). A production build MUST replace it with
//! the real first-party public key and keep the corresponding private key
//! secret; `scripts/plugins/sign.mjs` signs with the matching seed for local
//! development only.

use crate::error::{CogniaError, CogniaResult};
use crate::platform::fs;
use crate::plugin::signature::{self, SignatureDescriptor};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Publisher key id reserved for first-party (bundled) plugins.
pub const FIRST_PARTY_PUBLISHER_KEY_ID: &str = "cognia-first-party";

/// Embedded first-party Ed25519 public key (hex). DEV placeholder — replace in
/// production. Corresponds to the `sign.mjs` default dev seed.
pub const FIRST_PARTY_PUBLIC_KEY_HEX: &str =
    "197f6b23e16c8532c6abc838facd5ea789be0c76b2920334039bfa8b3d368d61";

#[cfg(test)]
static TEST_TRUST_PATH_OVERRIDE: once_cell::sync::Lazy<std::sync::Mutex<Option<PathBuf>>> =
    once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

/// Serializes tests that touch the global publisher-trust path override.
#[cfg(test)]
pub(crate) static TEST_PUBLISHER_TRUST_LOCK: once_cell::sync::Lazy<std::sync::Mutex<()>> =
    once_cell::sync::Lazy::new(|| std::sync::Mutex::new(()));

/// One trusted publisher key.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrustedPublisher {
    pub key_id: String,
    pub public_key_hex: String,
    pub label: String,
    pub added_at: String,
    #[serde(default)]
    pub revoked: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PublisherTrustRegistry {
    #[serde(default)]
    pub publishers: Vec<TrustedPublisher>,
}

/// Result of evaluating a plugin artifact's signature.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SignatureStatus {
    /// Signed by the embedded first-party key.
    FirstParty,
    /// Signed by a trusted publisher key in the registry.
    TrustedPublisher,
    /// No signature present.
    Unsigned,
    /// Signature present but the key is unknown or revoked.
    UntrustedPublisher,
    /// Signature present but cryptographic verification failed.
    SignatureInvalid,
}

impl SignatureStatus {
    /// Whether this status should pass under `Strict` enforcement.
    pub fn is_trusted(self) -> bool {
        matches!(self, Self::FirstParty | Self::TrustedPublisher)
    }
}

fn now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339()
}

impl PublisherTrustRegistry {
    fn registry_path() -> Option<PathBuf> {
        #[cfg(test)]
        if let Ok(guard) = TEST_TRUST_PATH_OVERRIDE.lock() {
            if let Some(path) = guard.clone() {
                return Some(path);
            }
        }
        fs::get_cognia_dir().map(|dir| dir.join("state").join("trusted_publishers.json"))
    }

    pub async fn load() -> CogniaResult<Self> {
        let path = Self::registry_path().ok_or_else(|| {
            CogniaError::Config("Could not determine publisher trust registry path".into())
        })?;

        if !fs::exists(&path).await {
            return Ok(Self::default());
        }

        let content = fs::read_file_string(&path).await?;
        match serde_json::from_str::<PublisherTrustRegistry>(&content) {
            Ok(registry) => Ok(registry),
            Err(parse_err) => {
                let timestamp = chrono::Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
                let backup =
                    path.with_file_name(format!("trusted_publishers.corrupt.{}.json", timestamp));
                if let Err(quarantine_err) = fs::move_file(&path, &backup).await {
                    log::warn!(
                        "Failed to quarantine malformed publisher trust registry at {:?}: {}",
                        path,
                        quarantine_err
                    );
                }
                log::warn!(
                    "Recovered from malformed publisher trust registry at {:?}: {}",
                    path,
                    parse_err
                );
                Ok(Self::default())
            }
        }
    }

    pub async fn save(&self) -> CogniaResult<()> {
        let path = Self::registry_path().ok_or_else(|| {
            CogniaError::Config("Could not determine publisher trust registry path".into())
        })?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).await?;
        }
        let content = serde_json::to_string_pretty(self).map_err(|e| {
            CogniaError::Config(format!("Failed to serialize publisher trust registry: {}", e))
        })?;
        fs::write_file_atomic(&path, content.as_bytes()).await?;
        Ok(())
    }

    /// Resolve a publisher key id to its public key hex. The embedded first-party
    /// key is always available and cannot be revoked from disk.
    pub fn resolve_public_key(&self, key_id: &str) -> Option<String> {
        if key_id == FIRST_PARTY_PUBLISHER_KEY_ID {
            return Some(FIRST_PARTY_PUBLIC_KEY_HEX.to_string());
        }
        self.publishers
            .iter()
            .find(|p| p.key_id == key_id && !p.revoked)
            .map(|p| p.public_key_hex.clone())
    }

    /// Evaluate a plugin artifact's signature against the trust registry.
    pub fn evaluate(
        &self,
        descriptor: &SignatureDescriptor,
        signature_hex: Option<&str>,
        publisher_key_id: Option<&str>,
    ) -> SignatureStatus {
        let signature_hex = match signature_hex {
            Some(s) if !s.trim().is_empty() => s,
            _ => return SignatureStatus::Unsigned,
        };
        let key_id = publisher_key_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(FIRST_PARTY_PUBLISHER_KEY_ID);
        let Some(public_key_hex) = self.resolve_public_key(key_id) else {
            return SignatureStatus::UntrustedPublisher;
        };
        let message = signature::signing_message(descriptor);
        if !signature::verify(&message, signature_hex, &public_key_hex) {
            return SignatureStatus::SignatureInvalid;
        }
        if key_id == FIRST_PARTY_PUBLISHER_KEY_ID {
            SignatureStatus::FirstParty
        } else {
            SignatureStatus::TrustedPublisher
        }
    }

    /// Add (or refresh) a trusted publisher key.
    pub fn trust(&mut self, key_id: &str, public_key_hex: &str, label: &str) {
        self.publishers.retain(|p| p.key_id != key_id);
        self.publishers.push(TrustedPublisher {
            key_id: key_id.to_string(),
            public_key_hex: public_key_hex.trim().to_string(),
            label: label.to_string(),
            added_at: now_rfc3339(),
            revoked: false,
        });
    }

    /// Revoke a publisher key. Returns true when an entry was marked revoked.
    pub fn revoke(&mut self, key_id: &str) -> bool {
        let mut changed = false;
        for p in self.publishers.iter_mut() {
            if p.key_id == key_id && !p.revoked {
                p.revoked = true;
                changed = true;
            }
        }
        changed
    }

    /// List trusted publishers, including the always-present first-party key.
    pub fn list(&self) -> Vec<TrustedPublisher> {
        let mut out = vec![TrustedPublisher {
            key_id: FIRST_PARTY_PUBLISHER_KEY_ID.to_string(),
            public_key_hex: FIRST_PARTY_PUBLIC_KEY_HEX.to_string(),
            label: "CogniaLauncher (first-party)".to_string(),
            added_at: String::new(),
            revoked: false,
        }];
        out.extend(self.publishers.iter().cloned());
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    fn sign_descriptor(seed: [u8; 32], descriptor: &SignatureDescriptor) -> String {
        let key = SigningKey::from_bytes(&seed);
        let sig = key.sign(&signature::signing_message(descriptor));
        hex::encode(sig.to_bytes())
    }

    fn descriptor() -> SignatureDescriptor {
        SignatureDescriptor {
            plugin_id: "com.example.demo".to_string(),
            version: "1.0.0".to_string(),
            wasm_sha256: "a".repeat(64),
            manifest_sha256: "b".repeat(64),
        }
    }

    #[test]
    fn embedded_first_party_key_is_valid_hex() {
        let bytes = hex::decode(FIRST_PARTY_PUBLIC_KEY_HEX).expect("valid hex");
        assert_eq!(bytes.len(), 32, "first-party key must be 32 bytes");
    }

    #[test]
    fn unsigned_and_untrusted_and_invalid() {
        let reg = PublisherTrustRegistry::default();
        let d = descriptor();
        assert_eq!(reg.evaluate(&d, None, None), SignatureStatus::Unsigned);
        assert_eq!(reg.evaluate(&d, Some(""), None), SignatureStatus::Unsigned);
        // Signature present but key id unknown.
        assert_eq!(
            reg.evaluate(&d, Some(&"ab".repeat(64)), Some("nobody")),
            SignatureStatus::UntrustedPublisher
        );
        // Signature present, first-party key, but garbage signature.
        assert_eq!(
            reg.evaluate(&d, Some(&"cd".repeat(64)), None),
            SignatureStatus::SignatureInvalid
        );
    }

    #[test]
    fn trusted_publisher_roundtrip() {
        let seed = [9u8; 32];
        let key = SigningKey::from_bytes(&seed);
        let pubkey_hex = hex::encode(key.verifying_key().to_bytes());
        let d = descriptor();
        let sig = sign_descriptor(seed, &d);

        let mut reg = PublisherTrustRegistry::default();
        // Not trusted yet.
        assert_eq!(
            reg.evaluate(&d, Some(&sig), Some("acme")),
            SignatureStatus::UntrustedPublisher
        );
        // Trust the key → TrustedPublisher.
        reg.trust("acme", &pubkey_hex, "Acme Corp");
        assert_eq!(
            reg.evaluate(&d, Some(&sig), Some("acme")),
            SignatureStatus::TrustedPublisher
        );
        // Revoke → back to untrusted.
        assert!(reg.revoke("acme"));
        assert!(!reg.revoke("acme"));
        assert_eq!(
            reg.evaluate(&d, Some(&sig), Some("acme")),
            SignatureStatus::UntrustedPublisher
        );
    }

    #[test]
    fn dev_first_party_seed_verifies_against_embedded_key() {
        // The DEV signing seed used by scripts/plugins/sign.mjs (0x2a * 32) must
        // produce first-party-valid signatures against the embedded public key —
        // this ties the JS signer to the Rust verifier.
        let seed = [0x2au8; 32];
        let d = descriptor();
        let sig = sign_descriptor(seed, &d);
        let reg = PublisherTrustRegistry::default();
        assert_eq!(reg.evaluate(&d, Some(&sig), None), SignatureStatus::FirstParty);
        assert_eq!(
            reg.evaluate(&d, Some(&sig), Some(FIRST_PARTY_PUBLISHER_KEY_ID)),
            SignatureStatus::FirstParty
        );
    }

    #[test]
    fn list_always_includes_first_party() {
        let reg = PublisherTrustRegistry::default();
        let list = reg.list();
        assert!(list.iter().any(|p| p.key_id == FIRST_PARTY_PUBLISHER_KEY_ID));
    }

    #[tokio::test]
    async fn persistence_roundtrip_and_quarantine() {
        let _guard = TEST_PUBLISHER_TRUST_LOCK.lock().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("trusted_publishers.json");
        *TEST_TRUST_PATH_OVERRIDE.lock().unwrap() = Some(path.clone());

        let mut reg = PublisherTrustRegistry::default();
        reg.trust("acme", &"ab".repeat(32), "Acme");
        reg.save().await.unwrap();

        let loaded = PublisherTrustRegistry::load().await.unwrap();
        assert_eq!(loaded.publishers.len(), 1);
        assert_eq!(loaded.publishers[0].key_id, "acme");

        tokio::fs::write(&path, b"{not json").await.unwrap();
        let recovered = PublisherTrustRegistry::load().await.unwrap();
        assert!(recovered.publishers.is_empty());
        let quarantined = std::fs::read_dir(dir.path())
            .unwrap()
            .filter_map(|e| e.ok())
            .any(|e| {
                e.file_name()
                    .to_string_lossy()
                    .starts_with("trusted_publishers.corrupt.")
            });
        assert!(quarantined);

        *TEST_TRUST_PATH_OVERRIDE.lock().unwrap() = None;
    }
}
