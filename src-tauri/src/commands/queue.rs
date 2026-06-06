//! Tauri commands for the global package operation queue.

use crate::commands::package::SharedSettings;
use crate::core::operation_queue::{
    EnqueueRequest, Operation, RetryMode, SharedOperationQueue,
};
use tauri::State;

/// Enqueue install/uninstall/update operations. Returns the created records;
/// execution is asynchronous (watch `operation-queue-changed` /
/// `operation-progress` events).
#[tauri::command]
pub async fn queue_enqueue(
    requests: Vec<EnqueueRequest>,
    queue: State<'_, SharedOperationQueue>,
) -> Result<Vec<Operation>, String> {
    if requests.is_empty() {
        return Ok(Vec::new());
    }
    Ok(queue.enqueue(requests).await)
}

/// Snapshot of the whole queue (pending + running + recent terminal entries).
#[tauri::command]
pub async fn queue_list(
    queue: State<'_, SharedOperationQueue>,
) -> Result<Vec<Operation>, String> {
    Ok(queue.list().await)
}

/// Cancel an operation. Queued entries cancel instantly; running entries get
/// their provider subprocesses killed (the package manager may be left
/// mid-transaction — the UI should suggest a doctor run).
#[tauri::command]
pub async fn queue_cancel(
    id: String,
    queue: State<'_, SharedOperationQueue>,
) -> Result<bool, String> {
    queue.cancel(&id).await.map_err(|e| e.to_string())
}

/// Retry a failed/canceled/interrupted operation with a retry mode
/// (plain / as-admin / interactive / skip-integrity). The operation keeps its
/// id and attempt history.
#[tauri::command]
pub async fn queue_retry(
    id: String,
    mode: RetryMode,
    queue: State<'_, SharedOperationQueue>,
) -> Result<bool, String> {
    queue.retry(&id, mode).await.map_err(|e| e.to_string())
}

/// Move a queued operation to the front of the pending segment.
#[tauri::command]
pub async fn queue_promote(
    id: String,
    queue: State<'_, SharedOperationQueue>,
) -> Result<bool, String> {
    queue.promote(&id).await.map_err(|e| e.to_string())
}

/// Move a queued operation to the back of the pending segment.
#[tauri::command]
pub async fn queue_demote(
    id: String,
    queue: State<'_, SharedOperationQueue>,
) -> Result<bool, String> {
    queue.demote(&id).await.map_err(|e| e.to_string())
}

/// Remove terminal operations from the queue view.
#[tauri::command]
pub async fn queue_clear_finished(
    queue: State<'_, SharedOperationQueue>,
) -> Result<usize, String> {
    Ok(queue.clear_finished().await)
}

/// Set the queue parallelism (1-8); persisted in settings.
#[tauri::command]
pub async fn queue_set_max_parallel(
    value: u32,
    settings: State<'_, SharedSettings>,
) -> Result<(), String> {
    if value == 0 || value > 8 {
        return Err("max_parallel_operations must be 1-8".to_string());
    }
    let mut settings_guard = settings.write().await;
    settings_guard.general.max_parallel_operations = value;
    settings_guard.save().await.map_err(|e| e.to_string())
}
