use super::behavior::{canonical_key, create_shared_project_registry};
use super::types::*;
use crate::provider::ProviderRegistry;
use std::sync::Arc;
use tokio::sync::RwLock;

fn shared_registry() -> Arc<RwLock<ProviderRegistry>> {
    Arc::new(RwLock::new(ProviderRegistry::new()))
}

#[tokio::test]
async fn add_is_idempotent_by_canonical_path() {
    let storage = tempfile::tempdir().unwrap();
    let project_dir = tempfile::tempdir().unwrap();
    let shared = create_shared_project_registry(
        storage.path().to_path_buf(),
        shared_registry(),
    );

    let path = project_dir.path().to_string_lossy().to_string();
    {
        let mut reg = shared.write().await;
        reg.add(&path).await.unwrap();
        // Re-adding the same path must not duplicate.
        reg.add(&path).await.unwrap();
    }

    let reg = shared.read().await;
    assert_eq!(reg.list().len(), 1);
    let project = reg.get(&path).expect("project tracked");
    assert_eq!(project.path, canonical_key(&path));
    assert!(!project.has_manifest);
}

#[tokio::test]
async fn save_and_load_round_trip() {
    let storage = tempfile::tempdir().unwrap();
    let project_dir = tempfile::tempdir().unwrap();
    let path = project_dir.path().to_string_lossy().to_string();

    {
        let shared = create_shared_project_registry(
            storage.path().to_path_buf(),
            shared_registry(),
        );
        let mut reg = shared.write().await;
        reg.add(&path).await.unwrap();
    }

    // Fresh manager over the same storage should reload the persisted project.
    let shared = create_shared_project_registry(
        storage.path().to_path_buf(),
        shared_registry(),
    );
    {
        let mut reg = shared.write().await;
        reg.load().await.unwrap();
    }
    let reg = shared.read().await;
    assert_eq!(reg.list().len(), 1);
    assert!(reg.get(&path).is_some());
}

#[tokio::test]
async fn refresh_bumps_last_seen() {
    let storage = tempfile::tempdir().unwrap();
    let project_dir = tempfile::tempdir().unwrap();
    let path = project_dir.path().to_string_lossy().to_string();
    let shared = create_shared_project_registry(
        storage.path().to_path_buf(),
        shared_registry(),
    );

    let mut reg = shared.write().await;
    let added = reg.add(&path).await.unwrap();
    let refreshed = reg.refresh(&path).await.unwrap();
    assert_eq!(added.path, refreshed.path);
    assert!(refreshed.last_seen >= added.added_at);
}

#[tokio::test]
async fn active_profile_and_lock_hash_persist() {
    let storage = tempfile::tempdir().unwrap();
    let project_dir = tempfile::tempdir().unwrap();
    let path = project_dir.path().to_string_lossy().to_string();
    let shared = create_shared_project_registry(
        storage.path().to_path_buf(),
        shared_registry(),
    );

    let mut reg = shared.write().await;
    reg.add(&path).await.unwrap();
    let updated = reg
        .set_active_profile(&path, Some("dev".to_string()))
        .await
        .unwrap();
    assert_eq!(updated.active_profile.as_deref(), Some("dev"));

    reg.set_last_applied_lock_hash(&path, Some("hash123".to_string()))
        .await
        .unwrap();
    let project = reg.get(&path).unwrap();
    assert_eq!(project.last_applied_lock_hash.as_deref(), Some("hash123"));
}

#[tokio::test]
async fn refresh_unknown_project_errors() {
    let storage = tempfile::tempdir().unwrap();
    let shared = create_shared_project_registry(
        storage.path().to_path_buf(),
        shared_registry(),
    );
    let mut reg = shared.write().await;
    assert!(reg.refresh("/nonexistent/untracked").await.is_err());
}

#[test]
fn tracked_project_serializes_camel_case() {
    let project = TrackedProject {
        path: "/tmp/demo".to_string(),
        name: "demo".to_string(),
        detected: vec![TrackedEnvSnapshot {
            env_type: "node".to_string(),
            version: "20.11.0".to_string(),
            source: ".nvmrc".to_string(),
            source_type: "local".to_string(),
        }],
        active_profile: Some("dev".to_string()),
        last_applied_lock_hash: None,
        has_manifest: true,
        added_at: "2026-06-08T00:00:00Z".to_string(),
        last_seen: "2026-06-08T00:00:00Z".to_string(),
    };
    let json = serde_json::to_string(&project).unwrap();
    assert!(json.contains("\"activeProfile\""));
    assert!(json.contains("\"hasManifest\""));
    assert!(json.contains("\"sourceType\""));
    assert!(json.contains("\"lastSeen\""));
    // Round-trips back to an equal value.
    let parsed: TrackedProject = serde_json::from_str(&json).unwrap();
    assert_eq!(parsed, project);
}
