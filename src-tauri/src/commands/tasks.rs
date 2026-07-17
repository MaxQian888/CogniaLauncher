//! Project task-runner commands (GUI surface of `core::task_runner`).
//!
//! `task_run` streams progress as `task-run-progress` Tauri events tagged
//! with a caller-supplied `run_id`; `task_cancel` aborts a running task run
//! (in-flight processes finish their current command, downstream tasks are
//! not started).

use crate::commands::package::SharedRegistry;
use crate::core::environment::EnvironmentManager;
use crate::core::task_runner::{
    list_tasks, run_tasks, TaskEvent, TaskListEntry, TaskRunOptions, TaskRunReport,
};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::RwLock;

/// Cancellation flags per run id.
pub type SharedTaskRuns = Arc<RwLock<HashMap<String, Arc<AtomicBool>>>>;

/// Streamed progress payload (event name: `task-run-progress`).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TaskRunProgress {
    run_id: String,
    #[serde(flatten)]
    event: TaskEvent,
}

/// List the effective tasks for a project directory.
#[tauri::command]
pub async fn task_list(dir: String) -> Result<Vec<TaskListEntry>, String> {
    list_tasks(std::path::Path::new(&dir))
        .await
        .map_err(|e| e.to_string())
}

/// Run tasks for a project directory, streaming `task-run-progress` events.
#[tauri::command]
pub async fn task_run(
    dir: String,
    names: Vec<String>,
    run_id: String,
    args: Option<Vec<String>>,
    force: Option<bool>,
    jobs: Option<usize>,
    app_handle: AppHandle,
    registry: State<'_, SharedRegistry>,
    runs: State<'_, SharedTaskRuns>,
) -> Result<TaskRunReport, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    runs.write().await.insert(run_id.clone(), cancel.clone());

    let manager = EnvironmentManager::new(registry.inner().clone());
    let emit_run_id = run_id.clone();
    let sink: crate::core::task_runner::TaskEventSink = Arc::new(move |event| {
        let _ = app_handle.emit(
            "task-run-progress",
            TaskRunProgress {
                run_id: emit_run_id.clone(),
                event,
            },
        );
    });

    let options = TaskRunOptions {
        args: args.unwrap_or_default(),
        jobs: jobs.unwrap_or(0),
        force: force.unwrap_or(false),
    };
    // Cancellation: run in a select against the flag so a cancel stops
    // scheduling promptly (the current command still runs to completion).
    let result = {
        let run = run_tasks(
            std::path::Path::new(&dir),
            &names,
            options,
            &manager,
            sink,
        );
        tokio::pin!(run);
        let report = loop {
            if cancel.load(Ordering::Relaxed) {
                // No cooperative kill of in-flight processes in v1; the
                // pinned future is dropped, aborting pending scheduling.
                break Err("task run cancelled".to_string());
            }
            match tokio::time::timeout(std::time::Duration::from_millis(200), &mut run).await {
                Ok(result) => break result.map_err(|e| e.to_string()),
                Err(_) => continue,
            }
        };
        report
    };

    runs.write().await.remove(&run_id);
    result
}

/// Request cancellation of a running task run.
#[tauri::command]
pub async fn task_cancel(run_id: String, runs: State<'_, SharedTaskRuns>) -> Result<bool, String> {
    let runs = runs.read().await;
    match runs.get(&run_id) {
        Some(flag) => {
            flag.store(true, Ordering::Relaxed);
            Ok(true)
        }
        None => Ok(false),
    }
}
