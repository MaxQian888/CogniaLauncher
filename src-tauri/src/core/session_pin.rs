//! Session-scoped version pins.
//!
//! A session pin is an ephemeral version override sitting at the top of the
//! resolution order: **session > project > global**. Pins are persisted to
//! `state/session_pins.json` so the GUI process and the short-lived CLI
//! processes (`cognia hook resolve` runs once per prompt, `cognia env use
//! --session`, `cognia exec`) all see the same state — disk is the single
//! source of truth, read on use and written through on mutation (atomic
//! write + corrupt-file quarantine, same pattern as the trust registry).
//!
//! Isolation: pins are keyed by a session id. Interactive terminals get a
//! `COGNIA_SESSION_ID` exported by the shell-hook rc snippet (one per shell
//! instance, inherited by subshells); the GUI mutates the shared
//! `__global__` session. Resolution overlays the terminal's own pins over
//! the global ones. Sessions untouched for [`SESSION_TTL_SECS`] are pruned
//! on load (terminals rarely outlive three days; the global session is
//! never pruned).

use super::environment::{DetectedEnvironment, EnvironmentManager};
use crate::error::{CogniaError, CogniaResult};
use crate::platform::fs;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::path::Path;

const GLOBAL_SESSION: &str = "__global__";

/// Terminal session identity exported by the shell-hook rc snippet.
pub const SESSION_ID_ENV: &str = "COGNIA_SESSION_ID";

/// Sessions idle longer than this are pruned on load (3 days).
const SESSION_TTL_SECS: i64 = 3 * 24 * 60 * 60;

#[cfg(test)]
static TEST_STORE_PATH_OVERRIDE: once_cell::sync::Lazy<std::sync::Mutex<Option<PathBuf>>> =
    once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

#[cfg(test)]
pub(crate) fn set_test_store_path(path: PathBuf) {
    *TEST_STORE_PATH_OVERRIDE.lock().unwrap() = Some(path);
}

#[cfg(test)]
pub(crate) fn clear_test_store_path() {
    *TEST_STORE_PATH_OVERRIDE.lock().unwrap() = None;
}

/// The current terminal's session id, when running under a hooked shell.
pub fn current_session_id() -> Option<String> {
    std::env::var(SESSION_ID_ENV).ok().filter(|s| !s.is_empty())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionPin {
    pub env_type: String,
    pub version: String,
    pub provider_id: Option<String>,
    /// Unix epoch milliseconds.
    pub set_at: i64,
}

/// One session's pins plus its last-touch timestamp (drives TTL pruning).
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct SessionEntry {
    #[serde(default)]
    pins: HashMap<String, SessionPin>,
    /// Unix epoch seconds of the last mutation.
    #[serde(default)]
    updated_at: i64,
}

#[derive(Debug, Default, Serialize, Deserialize)]
pub struct SessionPinStore {
    /// session key -> that session's pins.
    #[serde(default)]
    sessions: HashMap<String, SessionEntry>,
}

fn now_secs() -> i64 {
    chrono::Utc::now().timestamp()
}

impl SessionPinStore {
    fn store_path() -> Option<PathBuf> {
        #[cfg(test)]
        if let Ok(guard) = TEST_STORE_PATH_OVERRIDE.lock() {
            if let Some(path) = guard.clone() {
                return Some(path);
            }
        }
        fs::get_cognia_dir().map(|dir| dir.join("state").join("session_pins.json"))
    }

    /// Absolute path of the persisted store (for activation mtime tracking).
    pub fn state_file_path() -> Option<PathBuf> {
        Self::store_path()
    }

    /// Load from disk (empty store when absent), quarantining a corrupt file
    /// and pruning idle terminal sessions.
    pub async fn load() -> Self {
        let Some(path) = Self::store_path() else {
            return Self::default();
        };
        if !fs::exists(&path).await {
            return Self::default();
        }
        let mut store = match fs::read_file_string(&path).await {
            Ok(content) => match serde_json::from_str::<SessionPinStore>(&content) {
                Ok(store) => store,
                Err(parse_err) => {
                    let timestamp = chrono::Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
                    let backup =
                        path.with_file_name(format!("session_pins.corrupt.{}.json", timestamp));
                    if let Err(quarantine_err) = fs::move_file(&path, &backup).await {
                        log::warn!(
                            "Failed to quarantine malformed session-pin store at {:?}: {}",
                            path,
                            quarantine_err
                        );
                    }
                    log::warn!(
                        "Recovered from malformed session-pin store at {:?}: {}",
                        path,
                        parse_err
                    );
                    SessionPinStore::default()
                }
            },
            Err(_) => SessionPinStore::default(),
        };
        store.prune(now_secs());
        store
    }

    /// Persist atomically.
    pub async fn save(&self) -> CogniaResult<()> {
        let path = Self::store_path().ok_or_else(|| {
            CogniaError::Config("Could not determine session-pin store path".into())
        })?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).await?;
        }
        let content = serde_json::to_string_pretty(self)
            .map_err(|e| CogniaError::Config(format!("Failed to serialize session pins: {}", e)))?;
        fs::write_file_atomic(&path, content.as_bytes()).await?;
        Ok(())
    }

    /// Drop terminal sessions idle past the TTL and empty entries. The
    /// global session is exempt (the GUI mutates it at arbitrary intervals).
    fn prune(&mut self, now: i64) {
        self.sessions.retain(|key, entry| {
            key == GLOBAL_SESSION
                || (!entry.pins.is_empty() && now - entry.updated_at <= SESSION_TTL_SECS)
        });
    }

    fn session_key(session: Option<&str>) -> &str {
        session.unwrap_or(GLOBAL_SESSION)
    }

    pub fn set(&mut self, session: Option<&str>, pin: SessionPin) {
        let entry = self
            .sessions
            .entry(Self::session_key(session).to_string())
            .or_default();
        entry.pins.insert(pin.env_type.clone(), pin);
        entry.updated_at = now_secs();
    }

    pub fn get(&self, session: Option<&str>, env_type: &str) -> Option<&SessionPin> {
        self.sessions
            .get(Self::session_key(session))
            .and_then(|entry| entry.pins.get(env_type))
    }

    pub fn remove(&mut self, session: Option<&str>, env_type: &str) -> bool {
        let key = Self::session_key(session);
        let removed = self
            .sessions
            .get_mut(key)
            .map(|entry| {
                let removed = entry.pins.remove(env_type).is_some();
                entry.updated_at = now_secs();
                removed
            })
            .unwrap_or(false);
        if let Some(entry) = self.sessions.get(key) {
            if entry.pins.is_empty() {
                self.sessions.remove(key);
            }
        }
        removed
    }

    pub fn list(&self, session: Option<&str>) -> Vec<SessionPin> {
        let mut pins: Vec<SessionPin> = self
            .sessions
            .get(Self::session_key(session))
            .map(|entry| entry.pins.values().cloned().collect())
            .unwrap_or_default();
        pins.sort_by(|a, b| a.env_type.cmp(&b.env_type));
        pins
    }

    pub fn clear(&mut self, session: Option<&str>) {
        self.sessions.remove(Self::session_key(session));
    }

    /// The effective pins for a terminal: its own pins overlaid on the
    /// global session's (terminal wins per env type). `session = None`
    /// returns just the global pins.
    pub fn overlay_for(&self, session: Option<&str>) -> HashMap<String, SessionPin> {
        let mut effective: HashMap<String, SessionPin> = self
            .sessions
            .get(GLOBAL_SESSION)
            .map(|entry| entry.pins.clone())
            .unwrap_or_default();
        if let Some(id) = session {
            if let Some(entry) = self.sessions.get(id) {
                for (env_type, pin) in &entry.pins {
                    effective.insert(env_type.clone(), pin.clone());
                }
            }
        }
        effective
    }
}

/// Build a `DetectedEnvironment` representing a session pin.
pub fn session_detected(pin: &SessionPin) -> DetectedEnvironment {
    DetectedEnvironment {
        env_type: pin.env_type.clone(),
        version: pin.version.clone(),
        source: "session".to_string(),
        source_path: None,
        source_type: "session".to_string(),
        candidates: Vec::new(),
    }
}

/// Resolve the effective version with session precedence:
/// **current terminal's pin > global session pin > project detection**.
///
/// `start_path = None` only consults the session pins; the caller decides its
/// own fallback (e.g. `env_activate` falls back to the provider's current
/// global version).
pub async fn resolve_with_session(
    manager: &EnvironmentManager,
    env_type: &str,
    start_path: Option<&Path>,
) -> CogniaResult<Option<DetectedEnvironment>> {
    let logical = EnvironmentManager::logical_env_type(env_type);
    let store = SessionPinStore::load().await;
    let session = current_session_id();
    if let Some(pin) = store
        .get(session.as_deref(), &logical)
        .or_else(|| store.get(None, &logical))
    {
        return Ok(Some(session_detected(pin)));
    }
    match start_path {
        Some(path) => manager.detect_version(&logical, path).await,
        None => Ok(None),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use tokio::sync::RwLock;

    fn pin(env_type: &str, version: &str) -> SessionPin {
        SessionPin {
            env_type: env_type.to_string(),
            version: version.to_string(),
            provider_id: None,
            set_at: 0,
        }
    }

    #[test]
    fn set_get_roundtrip() {
        let mut store = SessionPinStore::default();
        store.set(None, pin("node", "20.11.1"));
        assert_eq!(store.get(None, "node").unwrap().version, "20.11.1");
        assert!(store.get(None, "python").is_none());
    }

    #[test]
    fn set_overwrites_previous_pin() {
        let mut store = SessionPinStore::default();
        store.set(None, pin("node", "20.11.1"));
        store.set(None, pin("node", "22.2.0"));
        assert_eq!(store.get(None, "node").unwrap().version, "22.2.0");
        assert_eq!(store.list(None).len(), 1);
    }

    #[test]
    fn remove_reports_presence() {
        let mut store = SessionPinStore::default();
        store.set(None, pin("node", "20.11.1"));
        assert!(store.remove(None, "node"));
        assert!(!store.remove(None, "node"));
        assert!(store.get(None, "node").is_none());
    }

    #[test]
    fn list_is_sorted_by_env_type() {
        let mut store = SessionPinStore::default();
        store.set(None, pin("python", "3.12.4"));
        store.set(None, pin("node", "20.11.1"));
        let listed = store.list(None);
        assert_eq!(listed.len(), 2);
        assert_eq!(listed[0].env_type, "node");
        assert_eq!(listed[1].env_type, "python");
    }

    #[test]
    fn sessions_are_isolated_and_overlay() {
        let mut store = SessionPinStore::default();
        store.set(None, pin("node", "20.11.1"));
        store.set(None, pin("python", "3.12.4"));
        store.set(Some("term-1"), pin("node", "18.19.0"));

        assert_eq!(store.get(None, "node").unwrap().version, "20.11.1");
        assert_eq!(
            store.get(Some("term-1"), "node").unwrap().version,
            "18.19.0"
        );

        // Overlay: the terminal's node wins, the global python shows through.
        let effective = store.overlay_for(Some("term-1"));
        assert_eq!(effective["node"].version, "18.19.0");
        assert_eq!(effective["python"].version, "3.12.4");
        // No session id -> just the global pins.
        let global_only = store.overlay_for(None);
        assert_eq!(global_only["node"].version, "20.11.1");

        store.clear(Some("term-1"));
        assert!(store.get(Some("term-1"), "node").is_none());
        assert!(store.get(None, "node").is_some());
    }

    #[test]
    fn prune_drops_idle_terminal_sessions_only() {
        let mut store = SessionPinStore::default();
        store.set(None, pin("node", "20.11.1"));
        store.set(Some("term-old"), pin("node", "18.19.0"));
        store.set(Some("term-fresh"), pin("node", "22.2.0"));
        // Age the old terminal past the TTL; keep the fresh one current.
        store.sessions.get_mut("term-old").unwrap().updated_at = 0;
        let now = now_secs();
        store.prune(now);
        assert!(store.sessions.contains_key(GLOBAL_SESSION));
        assert!(!store.sessions.contains_key("term-old"));
        assert!(store.sessions.contains_key("term-fresh"));
    }

    #[tokio::test]
    async fn persistence_roundtrip_and_quarantine() {
        // Shared with shell_hook/manifest_trust tests: one lock guards every
        // global test-path override.
        let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("session_pins.json");
        set_test_store_path(path.clone());

        let mut store = SessionPinStore::default();
        store.set(Some("term-1"), pin("node", "22.2.0"));
        store.save().await.unwrap();

        let loaded = SessionPinStore::load().await;
        assert_eq!(
            loaded.get(Some("term-1"), "node").unwrap().version,
            "22.2.0"
        );

        // Corrupt file is quarantined and replaced with an empty store.
        tokio::fs::write(&path, b"{not json").await.unwrap();
        let recovered = SessionPinStore::load().await;
        assert!(recovered.sessions.is_empty());
        let quarantined = std::fs::read_dir(dir.path())
            .unwrap()
            .filter_map(|entry| entry.ok())
            .any(|entry| {
                entry
                    .file_name()
                    .to_string_lossy()
                    .starts_with("session_pins.corrupt.")
            });
        assert!(quarantined);

        clear_test_store_path();
    }

    #[tokio::test]
    async fn resolve_prefers_session_pin() {
        // Shared with shell_hook/manifest_trust tests: one lock guards every
        // global test-path override.
        let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let dir = tempfile::tempdir().unwrap();
        set_test_store_path(dir.path().join("session_pins.json"));

        // Manager with an empty registry: detection would find nothing, the
        // (global-session) pin must still win without touching providers.
        let registry = Arc::new(RwLock::new(crate::provider::ProviderRegistry::new()));
        let manager = EnvironmentManager::new(registry);
        let mut store = SessionPinStore::default();
        store.set(None, pin("node", "22.2.0"));
        store.save().await.unwrap();

        let resolved = resolve_with_session(&manager, "node", None)
            .await
            .expect("resolve")
            .expect("pin present");
        assert_eq!(resolved.version, "22.2.0");
        assert_eq!(resolved.source_type, "session");
        assert_eq!(resolved.source, "session");

        clear_test_store_path();
    }

    #[tokio::test]
    async fn resolve_without_pin_and_path_is_none() {
        // Shared with shell_hook/manifest_trust tests: one lock guards every
        // global test-path override.
        let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let dir = tempfile::tempdir().unwrap();
        set_test_store_path(dir.path().join("session_pins.json"));

        let registry = Arc::new(RwLock::new(crate::provider::ProviderRegistry::new()));
        let manager = EnvironmentManager::new(registry);
        let resolved = resolve_with_session(&manager, "node", None)
            .await
            .expect("resolve");
        assert!(resolved.is_none());

        clear_test_store_path();
    }
}
