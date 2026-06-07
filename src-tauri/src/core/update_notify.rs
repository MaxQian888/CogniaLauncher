//! Update-notification deduplication (UniGetUI model).
//!
//! The Windows notification plugin has no reliable tag/replace API, so the
//! cross-platform answer is fingerprint deduplication: a stable hash over the
//! actionable update set `(provider, name, latest_version)`. A notification
//! fires only when the fingerprint CHANGED since the last one — repeated
//! background checks finding the same updates stay silent, and clearing all
//! updates resets the state so the next batch notifies again.
//!
//! Persisted at `<cognia>/state/update_notify.json` with the standard
//! atomic-write + corrupt-file-quarantine pattern.

use crate::error::{CogniaError, CogniaResult};
use crate::platform::fs;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::PathBuf;

#[cfg(test)]
static TEST_NOTIFY_PATH_OVERRIDE: once_cell::sync::Lazy<std::sync::Mutex<Option<PathBuf>>> =
    once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UpdateNotifyState {
    /// Fingerprint of the update set last notified about ("" = none yet).
    #[serde(default)]
    pub last_fingerprint: String,
    #[serde(default)]
    pub last_notified_at: Option<String>,
}

/// Stable fingerprint over the actionable update set. Order-insensitive.
pub fn update_fingerprint(updates: &[(String, String, String)]) -> String {
    let mut entries: Vec<String> = updates
        .iter()
        .map(|(provider, name, latest)| {
            format!(
                "{}\u{1}{}\u{1}{}",
                provider.to_lowercase(),
                name.to_lowercase(),
                latest
            )
        })
        .collect();
    entries.sort();
    hex::encode(Sha256::digest(entries.join("\u{2}").as_bytes()))
}

impl UpdateNotifyState {
    fn state_path() -> Option<PathBuf> {
        #[cfg(test)]
        if let Ok(guard) = TEST_NOTIFY_PATH_OVERRIDE.lock() {
            if let Some(path) = guard.clone() {
                return Some(path);
            }
        }
        fs::get_cognia_dir().map(|dir| dir.join("state").join("update_notify.json"))
    }

    pub async fn load() -> CogniaResult<Self> {
        let path = Self::state_path()
            .ok_or_else(|| CogniaError::Config("Could not determine notify state path".into()))?;

        if !fs::exists(&path).await {
            return Ok(Self::default());
        }

        let content = fs::read_file_string(&path).await?;
        match serde_json::from_str::<UpdateNotifyState>(&content) {
            Ok(state) => Ok(state),
            Err(parse_err) => {
                let timestamp = chrono::Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
                let backup =
                    path.with_file_name(format!("update_notify.corrupt.{}.json", timestamp));
                if let Err(quarantine_err) = fs::move_file(&path, &backup).await {
                    log::warn!(
                        "Failed to quarantine malformed notify state at {:?}: {}",
                        path,
                        quarantine_err
                    );
                }
                log::warn!(
                    "Recovered from malformed notify state at {:?}: {}",
                    path,
                    parse_err
                );
                Ok(Self::default())
            }
        }
    }

    pub async fn save(&self) -> CogniaResult<()> {
        let path = Self::state_path()
            .ok_or_else(|| CogniaError::Config("Could not determine notify state path".into()))?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).await?;
        }
        let content = serde_json::to_string_pretty(self)
            .map_err(|e| CogniaError::Config(format!("Failed to serialize notify state: {}", e)))?;
        fs::write_file_atomic(&path, content.as_bytes()).await?;
        Ok(())
    }

    /// Whether a notification should fire for `fingerprint`, recording it
    /// when yes. An empty update set never notifies but clears the state so
    /// the same updates reappearing later notify again.
    pub fn should_notify(&mut self, fingerprint: &str, has_updates: bool) -> bool {
        if !has_updates {
            self.last_fingerprint.clear();
            return false;
        }
        if self.last_fingerprint == fingerprint {
            return false;
        }
        self.last_fingerprint = fingerprint.to_string();
        self.last_notified_at = Some(chrono::Utc::now().to_rfc3339());
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn upd(provider: &str, name: &str, latest: &str) -> (String, String, String) {
        (provider.to_string(), name.to_string(), latest.to_string())
    }

    #[test]
    fn fingerprint_is_order_insensitive_and_version_sensitive() {
        let a = update_fingerprint(&[upd("npm", "ts", "5.5.0"), upd("pip", "rq", "2.0")]);
        let b = update_fingerprint(&[upd("pip", "rq", "2.0"), upd("npm", "ts", "5.5.0")]);
        assert_eq!(a, b);

        let newer = update_fingerprint(&[upd("npm", "ts", "5.6.0"), upd("pip", "rq", "2.0")]);
        assert_ne!(a, newer);
    }

    #[test]
    fn should_notify_dedupes_until_set_changes() {
        let mut state = UpdateNotifyState::default();
        let fp1 = update_fingerprint(&[upd("npm", "ts", "5.5.0")]);
        let fp2 = update_fingerprint(&[upd("npm", "ts", "5.6.0")]);

        // First sighting notifies; the identical set stays silent.
        assert!(state.should_notify(&fp1, true));
        assert!(!state.should_notify(&fp1, true));
        // A changed set notifies again.
        assert!(state.should_notify(&fp2, true));

        // Everything updated -> no notification, state cleared.
        assert!(!state.should_notify("", false));
        // The same updates reappearing later notify again.
        assert!(state.should_notify(&fp2, true));
    }

    #[tokio::test]
    async fn persistence_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("update_notify.json");
        *TEST_NOTIFY_PATH_OVERRIDE.lock().unwrap() = Some(path.clone());

        let mut state = UpdateNotifyState::default();
        assert!(state.should_notify("abc", true));
        state.save().await.unwrap();

        let loaded = UpdateNotifyState::load().await.unwrap();
        assert_eq!(loaded.last_fingerprint, "abc");

        *TEST_NOTIFY_PATH_OVERRIDE.lock().unwrap() = None;
    }
}
