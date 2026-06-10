//! Session-scoped version pins.
//!
//! A session pin is an ephemeral version override that only affects processes
//! launched THROUGH Cognia (launch_with_env, env_activate, exec_shell_with_env,
//! terminal profiles). It lives in app memory, is never persisted, and sits at
//! the top of the resolution order: **session > project > global**.
//!
//! The store is keyed by an optional session key so per-terminal isolation can
//! be added later without breaking the API; v1 uses a single process-global
//! session (`None` -> `"__global__"`).

use super::environment::{DetectedEnvironment, EnvironmentManager};
use crate::error::CogniaResult;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;
use tokio::sync::RwLock;

const GLOBAL_SESSION: &str = "__global__";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionPin {
    pub env_type: String,
    pub version: String,
    pub provider_id: Option<String>,
    /// Unix epoch milliseconds.
    pub set_at: i64,
}

#[derive(Debug, Default)]
pub struct SessionPinStore {
    /// session key -> logical env type -> pin
    pins: HashMap<String, HashMap<String, SessionPin>>,
}

impl SessionPinStore {
    fn session_key(session: Option<&str>) -> &str {
        session.unwrap_or(GLOBAL_SESSION)
    }

    pub fn set(&mut self, session: Option<&str>, pin: SessionPin) {
        self.pins
            .entry(Self::session_key(session).to_string())
            .or_default()
            .insert(pin.env_type.clone(), pin);
    }

    pub fn get(&self, session: Option<&str>, env_type: &str) -> Option<&SessionPin> {
        self.pins
            .get(Self::session_key(session))
            .and_then(|pins| pins.get(env_type))
    }

    pub fn remove(&mut self, session: Option<&str>, env_type: &str) -> bool {
        self.pins
            .get_mut(Self::session_key(session))
            .map(|pins| pins.remove(env_type).is_some())
            .unwrap_or(false)
    }

    pub fn list(&self, session: Option<&str>) -> Vec<SessionPin> {
        let mut pins: Vec<SessionPin> = self
            .pins
            .get(Self::session_key(session))
            .map(|pins| pins.values().cloned().collect())
            .unwrap_or_default();
        pins.sort_by(|a, b| a.env_type.cmp(&b.env_type));
        pins
    }

    pub fn clear(&mut self, session: Option<&str>) {
        self.pins.remove(Self::session_key(session));
    }
}

pub type SharedSessionPinStore = Arc<RwLock<SessionPinStore>>;

/// Build a `DetectedEnvironment` representing a session pin.
fn session_detected(pin: &SessionPin) -> DetectedEnvironment {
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
/// **session pin > project detection (incl. global fallback)**.
///
/// `start_path = None` only consults the session pin; the caller decides its
/// own fallback (e.g. `env_activate` falls back to the provider's current
/// global version).
pub async fn resolve_with_session(
    manager: &EnvironmentManager,
    store: &SharedSessionPinStore,
    env_type: &str,
    start_path: Option<&Path>,
) -> CogniaResult<Option<DetectedEnvironment>> {
    let logical = EnvironmentManager::logical_env_type(env_type);
    if let Some(pin) = store.read().await.get(None, &logical) {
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
    fn sessions_are_isolated() {
        let mut store = SessionPinStore::default();
        store.set(None, pin("node", "20.11.1"));
        store.set(Some("term-1"), pin("node", "18.19.0"));
        assert_eq!(store.get(None, "node").unwrap().version, "20.11.1");
        assert_eq!(
            store.get(Some("term-1"), "node").unwrap().version,
            "18.19.0"
        );
        store.clear(Some("term-1"));
        assert!(store.get(Some("term-1"), "node").is_none());
        assert!(store.get(None, "node").is_some());
    }

    #[tokio::test]
    async fn resolve_prefers_session_pin() {
        // Manager with an empty registry: detection would find nothing, the
        // session pin must still win without touching providers.
        let registry = Arc::new(RwLock::new(crate::provider::ProviderRegistry::new()));
        let manager = EnvironmentManager::new(registry);
        let store: SharedSessionPinStore = Arc::new(RwLock::new(SessionPinStore::default()));
        store.write().await.set(None, pin("node", "22.2.0"));

        let resolved = resolve_with_session(&manager, &store, "node", None)
            .await
            .expect("resolve")
            .expect("pin present");
        assert_eq!(resolved.version, "22.2.0");
        assert_eq!(resolved.source_type, "session");
        assert_eq!(resolved.source, "session");
    }

    #[tokio::test]
    async fn resolve_without_pin_and_path_is_none() {
        let registry = Arc::new(RwLock::new(crate::provider::ProviderRegistry::new()));
        let manager = EnvironmentManager::new(registry);
        let store: SharedSessionPinStore = Arc::new(RwLock::new(SessionPinStore::default()));
        let resolved = resolve_with_session(&manager, &store, "node", None)
            .await
            .expect("resolve");
        assert!(resolved.is_none());
    }
}
