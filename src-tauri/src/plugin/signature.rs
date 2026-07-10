//! Ed25519 signature verification for plugins.
//!
//! Layered ON TOP of the existing SHA-256 checksum flow (never replaces it). A
//! signature commits to a canonical *artifact descriptor* that binds the WASM
//! bytes (via the existing checksum) AND `plugin.toml` (via `manifest_sha256`),
//! so a valid signature transitively re-verifies both. This closes the gap where
//! an unsigned `plugin.toml` could have its declared permissions swapped without
//! detection even when the `.wasm` checksum still matched.
//!
//! Verification is RNG-free, so this pulls in `ed25519-dalek` without a `rand`
//! dependency.

use ed25519_dalek::{Signature, VerifyingKey};
use sha2::{Digest, Sha256};

/// Canonical descriptor of a plugin artifact that a signature commits to.
#[derive(Debug, Clone)]
pub struct SignatureDescriptor {
    pub plugin_id: String,
    pub version: String,
    /// Lowercase hex SHA-256 of `plugin.wasm` (the existing checksum).
    pub wasm_sha256: String,
    /// Lowercase hex SHA-256 of the raw `plugin.toml` bytes.
    pub manifest_sha256: String,
}

/// Signature enforcement policy. Mirrors `PermissionEnforcementMode`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SignatureEnforcementMode {
    /// Signatures are ignored entirely.
    Off,
    /// Verify and surface status, but never block an install.
    Warn,
    /// A missing / invalid / untrusted signature blocks the install.
    Strict,
}

impl SignatureEnforcementMode {
    pub fn from_config_value(value: &str) -> Self {
        match value.trim().to_ascii_lowercase().as_str() {
            "strict" => Self::Strict,
            "off" => Self::Off,
            _ => Self::Warn,
        }
    }

    pub fn as_config_value(self) -> &'static str {
        match self {
            Self::Off => "off",
            Self::Warn => "warn",
            Self::Strict => "strict",
        }
    }
}

/// Lowercase hex SHA-256 of raw bytes (e.g. `plugin.toml`).
pub fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

/// Stable, newline-joined bytes a signature is computed over. The field order is
/// fixed and versioned by the `cognia-plugin-signature-v1` prefix; changing it
/// would invalidate every existing signature.
pub fn signing_message(descriptor: &SignatureDescriptor) -> Vec<u8> {
    format!(
        "cognia-plugin-signature-v1\nplugin_id={}\nversion={}\nwasm_sha256={}\nmanifest_sha256={}",
        descriptor.plugin_id,
        descriptor.version,
        descriptor.wasm_sha256,
        descriptor.manifest_sha256,
    )
    .into_bytes()
}

/// Verify an Ed25519 signature (hex) over `message` with a public key (hex).
/// Returns false on any decode/length/verification failure (never panics).
pub fn verify(message: &[u8], signature_hex: &str, public_key_hex: &str) -> bool {
    let Ok(pk_bytes) = hex::decode(public_key_hex.trim()) else {
        return false;
    };
    let Ok(pk_arr): Result<[u8; 32], _> = pk_bytes.try_into() else {
        return false;
    };
    let Ok(vk) = VerifyingKey::from_bytes(&pk_arr) else {
        return false;
    };
    let Ok(sig_bytes) = hex::decode(signature_hex.trim()) else {
        return false;
    };
    let Ok(sig_arr): Result<[u8; 64], _> = sig_bytes.try_into() else {
        return false;
    };
    let signature = Signature::from_bytes(&sig_arr);
    vk.verify_strict(message, &signature).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    fn fixed_key() -> SigningKey {
        // Deterministic seed keeps the test RNG-free.
        SigningKey::from_bytes(&[7u8; 32])
    }

    fn descriptor() -> SignatureDescriptor {
        SignatureDescriptor {
            plugin_id: "com.example.demo".to_string(),
            version: "1.2.3".to_string(),
            wasm_sha256: "a".repeat(64),
            manifest_sha256: "b".repeat(64),
        }
    }

    #[test]
    fn sign_verify_roundtrip() {
        let key = fixed_key();
        let msg = signing_message(&descriptor());
        let sig = key.sign(&msg);
        let sig_hex = hex::encode(sig.to_bytes());
        let pk_hex = hex::encode(key.verifying_key().to_bytes());
        assert!(verify(&msg, &sig_hex, &pk_hex));
    }

    #[test]
    fn tampered_descriptor_fails() {
        let key = fixed_key();
        let sig = key.sign(&signing_message(&descriptor()));
        let sig_hex = hex::encode(sig.to_bytes());
        let pk_hex = hex::encode(key.verifying_key().to_bytes());

        let mut tampered = descriptor();
        tampered.wasm_sha256 = "c".repeat(64);
        assert!(!verify(&signing_message(&tampered), &sig_hex, &pk_hex));

        let mut tampered_manifest = descriptor();
        tampered_manifest.manifest_sha256 = "d".repeat(64);
        assert!(!verify(&signing_message(&tampered_manifest), &sig_hex, &pk_hex));
    }

    #[test]
    fn bad_inputs_fail_gracefully() {
        let msg = signing_message(&descriptor());
        assert!(!verify(&msg, "not-hex", &"a".repeat(64)));
        assert!(!verify(&msg, &"ab".repeat(64), "short"));
        assert!(!verify(&msg, "", ""));
    }

    #[test]
    fn mode_from_config_value() {
        assert_eq!(SignatureEnforcementMode::from_config_value("strict"), SignatureEnforcementMode::Strict);
        assert_eq!(SignatureEnforcementMode::from_config_value("off"), SignatureEnforcementMode::Off);
        assert_eq!(SignatureEnforcementMode::from_config_value("warn"), SignatureEnforcementMode::Warn);
        assert_eq!(SignatureEnforcementMode::from_config_value("bogus"), SignatureEnforcementMode::Warn);
    }
}
