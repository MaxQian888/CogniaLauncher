//! Global package operation queue (UniGetUI-inspired).
//!
//! Every install / uninstall / update runs through one ordered queue with:
//!
//! - configurable parallelism (`general.max_parallel_operations`, 1-8)
//! - cancellation: queued operations cancel instantly; running operations
//!   kill their provider subprocesses through the ambient
//!   [`crate::platform::process::OperationProcessContext`]
//! - retry modes that mutate the SAME operation record (id and attempt
//!   history preserved): plain, as-admin (elevator prefix), interactive,
//!   skip-integrity
//! - queue manipulation: promote / demote / run-next
//! - persistence at `<cognia>/state/operation_queue.json`; operations that
//!   were `Running` at shutdown reload as `Interrupted` (no auto-resume)
//!
//! Events: `operation-queue-changed` (full snapshot) and
//! `operation-progress` (per-operation provider progress).

use crate::core::history::HistoryManager;
use crate::core::install_options::{InstallOptionsOperation, PackageInstallOptions};
use crate::core::package_pins::{PinDecision, PinStore};
use crate::core::PackageSpec;
use crate::error::{CogniaError, CogniaResult};
use crate::platform::{elevation, fs, process};
use crate::provider::{InstallRequest, ProviderRegistry, UninstallRequest};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::Emitter;
use tokio::sync::{watch, Mutex, Notify, RwLock};

/// Terminal entries kept in the persisted queue file.
const MAX_FINISHED_RETAINED: usize = 200;

#[cfg(test)]
static TEST_QUEUE_PATH_OVERRIDE: once_cell::sync::Lazy<std::sync::Mutex<Option<PathBuf>>> =
    once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OperationKind {
    Install,
    Uninstall,
    Update,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OperationStatus {
    InQueue,
    Running,
    Succeeded,
    Failed,
    Canceled,
    /// Was `Running` when the app shut down; requires an explicit retry.
    Interrupted,
}

impl OperationStatus {
    pub fn is_terminal(&self) -> bool {
        matches!(
            self,
            OperationStatus::Succeeded
                | OperationStatus::Failed
                | OperationStatus::Canceled
                | OperationStatus::Interrupted
        )
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RetryMode {
    Retry,
    RetryAsAdmin,
    RetryInteractive,
    RetrySkipIntegrity,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OperationAttempt {
    pub attempt: u32,
    pub started_at: String,
    pub finished_at: Option<String>,
    pub status: OperationStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// Retry mode that produced this attempt (None for the first attempt).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retry_mode: Option<RetryMode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Operation {
    /// Stable across retries.
    pub id: String,
    pub kind: OperationKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider: Option<String>,
    pub package: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    pub global: bool,
    pub force: bool,
    /// Effective install options snapshot; retry modes mutate this in place.
    #[serde(default)]
    pub install_options: PackageInstallOptions,
    pub status: OperationStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// Version actually installed (from the provider receipt).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolved_version: Option<String>,
    #[serde(default)]
    pub attempts: Vec<OperationAttempt>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct OperationQueueSnapshot {
    #[serde(default)]
    pub operations: Vec<Operation>,
}

/// Full-snapshot change event (the queue is small; snapshots are simpler and
/// more robust than diffs for the frontend store).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationQueueChangedEvent {
    pub operations: Vec<Operation>,
}

/// Per-operation provider progress, forwarded from `install_with_progress`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationProgressEvent {
    pub operation_id: String,
    pub package: String,
    pub stage: String,
    pub progress_percent: f32,
    pub message: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
}

/// Input for enqueueing one operation.
#[derive(Debug, Clone, Deserialize)]
pub struct EnqueueRequest {
    /// "provider:name@version" spec (PackageSpec syntax).
    pub spec: String,
    pub kind: OperationKind,
    #[serde(default)]
    pub global: Option<bool>,
    #[serde(default)]
    pub force: Option<bool>,
}

fn now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339()
}

fn queue_path() -> Option<PathBuf> {
    #[cfg(test)]
    if let Ok(guard) = TEST_QUEUE_PATH_OVERRIDE.lock() {
        if let Some(path) = guard.clone() {
            return Some(path);
        }
    }
    fs::get_cognia_dir().map(|dir| dir.join("state").join("operation_queue.json"))
}

impl OperationQueueSnapshot {
    pub async fn load() -> CogniaResult<Self> {
        let path = queue_path()
            .ok_or_else(|| CogniaError::Config("Could not determine queue path".into()))?;
        if !fs::exists(&path).await {
            return Ok(Self::default());
        }
        let content = fs::read_file_string(&path).await?;
        match serde_json::from_str::<OperationQueueSnapshot>(&content) {
            Ok(mut snapshot) => {
                // Operations that were running when the app died are
                // interrupted; they never auto-resume.
                for op in &mut snapshot.operations {
                    if op.status == OperationStatus::Running {
                        op.status = OperationStatus::Interrupted;
                        op.error = Some("interrupted by application shutdown".into());
                        op.updated_at = now_rfc3339();
                    }
                }
                Ok(snapshot)
            }
            Err(parse_err) => {
                let timestamp = chrono::Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
                let backup =
                    path.with_file_name(format!("operation_queue.corrupt.{}.json", timestamp));
                if let Err(quarantine_err) = fs::move_file(&path, &backup).await {
                    log::warn!(
                        "Failed to quarantine malformed operation queue at {:?}: {}",
                        path,
                        quarantine_err
                    );
                }
                log::warn!(
                    "Recovered from malformed operation queue at {:?}: {}",
                    path,
                    parse_err
                );
                Ok(Self::default())
            }
        }
    }

    pub async fn save(&self) -> CogniaResult<()> {
        let path = queue_path()
            .ok_or_else(|| CogniaError::Config("Could not determine queue path".into()))?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).await?;
        }

        // Trim terminal entries beyond the retention window (newest first).
        let mut trimmed = self.clone();
        let mut finished_seen = 0usize;
        let mut keep: Vec<Operation> = Vec::with_capacity(trimmed.operations.len());
        for op in trimmed.operations.iter().rev() {
            if op.status.is_terminal() {
                finished_seen += 1;
                if finished_seen > MAX_FINISHED_RETAINED {
                    continue;
                }
            }
            keep.push(op.clone());
        }
        keep.reverse();
        trimmed.operations = keep;

        let content = serde_json::to_string_pretty(&trimmed)
            .map_err(|e| CogniaError::Config(format!("Failed to serialize queue: {}", e)))?;
        fs::write_file_atomic(&path, content.as_bytes()).await?;
        Ok(())
    }
}

/// Dependencies the runner needs to execute operations.
pub struct OperationQueueDeps {
    pub registry: Arc<RwLock<ProviderRegistry>>,
    pub settings: Arc<RwLock<crate::config::Settings>>,
    pub pin_store: Arc<RwLock<PinStore>>,
    pub install_options: Arc<RwLock<crate::core::install_options::InstallOptionsStore>>,
}

pub struct OperationQueueManager {
    operations: RwLock<Vec<Operation>>,
    notify: Notify,
    deps: OperationQueueDeps,
    app_handle: tauri::AppHandle,
    /// Cancel senders for running operations + the "cancel requested" marker
    /// used to classify the terminal status.
    cancel_senders: Mutex<HashMap<String, watch::Sender<bool>>>,
    running_count: std::sync::atomic::AtomicUsize,
}

pub type SharedOperationQueue = Arc<OperationQueueManager>;

impl OperationQueueManager {
    pub fn new(
        app_handle: tauri::AppHandle,
        deps: OperationQueueDeps,
        initial: OperationQueueSnapshot,
    ) -> Arc<Self> {
        Arc::new(Self {
            operations: RwLock::new(initial.operations),
            notify: Notify::new(),
            deps,
            app_handle,
            cancel_senders: Mutex::new(HashMap::new()),
            running_count: std::sync::atomic::AtomicUsize::new(0),
        })
    }

    /// Spawn the background scheduler. Call once at startup.
    pub fn start(self: &Arc<Self>) {
        let manager = Arc::clone(self);
        tauri::async_runtime::spawn(async move {
            loop {
                manager.schedule_pending().await;
                manager.notify.notified().await;
            }
        });
    }

    // -- public API ---------------------------------------------------------

    pub async fn list(&self) -> Vec<Operation> {
        self.operations.read().await.clone()
    }

    /// Enqueue operations parsed from `provider:name@version` specs.
    pub async fn enqueue(&self, requests: Vec<EnqueueRequest>) -> Vec<Operation> {
        let mut created = Vec::with_capacity(requests.len());
        {
            let install_options = self.deps.install_options.read().await;
            let mut operations = self.operations.write().await;
            for request in requests {
                let spec = PackageSpec::parse(&request.spec);
                let effective = install_options
                    .effective(spec.provider.as_deref().unwrap_or(""), &spec.name);
                let now = now_rfc3339();
                let op = Operation {
                    id: uuid::Uuid::new_v4().to_string(),
                    kind: request.kind,
                    provider: spec.provider,
                    package: spec.name,
                    version: spec.version,
                    global: request.global.unwrap_or(true),
                    force: request.force.unwrap_or(false),
                    install_options: effective,
                    status: OperationStatus::InQueue,
                    error: None,
                    resolved_version: None,
                    attempts: Vec::new(),
                    created_at: now.clone(),
                    updated_at: now,
                };
                created.push(op.clone());
                operations.push(op);
            }
        }
        self.after_mutation().await;
        created
    }

    /// Cancel an operation. Queued operations cancel immediately; running
    /// operations get their provider subprocesses killed (the package manager
    /// may be left mid-transaction — surface a doctor hint in the UI).
    pub async fn cancel(&self, id: &str) -> CogniaResult<bool> {
        let mut signaled = false;
        {
            let senders = self.cancel_senders.lock().await;
            if let Some(sender) = senders.get(id) {
                let _ = sender.send(true);
                signaled = true;
            }
        }
        if signaled {
            // The running task observes the kill and finalizes as Canceled.
            return Ok(true);
        }

        let mut changed = false;
        {
            let mut operations = self.operations.write().await;
            if let Some(op) = operations.iter_mut().find(|op| op.id == id) {
                if op.status == OperationStatus::InQueue {
                    op.status = OperationStatus::Canceled;
                    op.error = Some("canceled before start".into());
                    op.updated_at = now_rfc3339();
                    changed = true;
                }
            }
        }
        if changed {
            self.after_mutation().await;
        }
        Ok(changed)
    }

    /// Re-queue a failed/canceled/interrupted operation, mutating its options
    /// according to the retry mode. The operation id and history are kept.
    pub async fn retry(&self, id: &str, mode: RetryMode) -> CogniaResult<bool> {
        let mut changed = false;
        {
            let mut operations = self.operations.write().await;
            if let Some(op) = operations.iter_mut().find(|op| op.id == id) {
                if matches!(
                    op.status,
                    OperationStatus::Failed
                        | OperationStatus::Canceled
                        | OperationStatus::Interrupted
                ) {
                    match mode {
                        RetryMode::Retry => {}
                        RetryMode::RetryAsAdmin => {
                            op.install_options.run_elevated = Some(true);
                        }
                        RetryMode::RetryInteractive => {
                            op.install_options.interactive = Some(true);
                        }
                        RetryMode::RetrySkipIntegrity => {
                            op.install_options.skip_integrity = Some(true);
                        }
                    }
                    op.status = OperationStatus::InQueue;
                    op.error = None;
                    op.updated_at = now_rfc3339();
                    // Tag the upcoming attempt with its retry mode.
                    op.attempts.push(OperationAttempt {
                        attempt: op.attempts.len() as u32 + 1,
                        started_at: String::new(),
                        finished_at: None,
                        status: OperationStatus::InQueue,
                        error: None,
                        retry_mode: Some(mode),
                    });
                    changed = true;
                }
            }
        }
        if changed {
            self.after_mutation().await;
        }
        Ok(changed)
    }

    /// Move a queued operation to the front of the pending segment.
    pub async fn promote(&self, id: &str) -> CogniaResult<bool> {
        self.reorder(id, true).await
    }

    /// Move a queued operation to the back of the pending segment.
    pub async fn demote(&self, id: &str) -> CogniaResult<bool> {
        self.reorder(id, false).await
    }

    async fn reorder(&self, id: &str, to_front: bool) -> CogniaResult<bool> {
        let mut changed = false;
        {
            let mut operations = self.operations.write().await;
            let position = operations
                .iter()
                .position(|op| op.id == id && op.status == OperationStatus::InQueue);
            if let Some(position) = position {
                let op = operations.remove(position);
                if to_front {
                    let first_pending = operations
                        .iter()
                        .position(|other| other.status == OperationStatus::InQueue)
                        .unwrap_or(operations.len());
                    operations.insert(first_pending, op);
                } else {
                    let last_pending = operations
                        .iter()
                        .rposition(|other| other.status == OperationStatus::InQueue)
                        .map(|index| index + 1)
                        .unwrap_or(operations.len());
                    operations.insert(last_pending, op);
                }
                changed = true;
            }
        }
        if changed {
            self.after_mutation().await;
        }
        Ok(changed)
    }

    /// Remove terminal operations from the queue view.
    pub async fn clear_finished(&self) -> usize {
        let removed = {
            let mut operations = self.operations.write().await;
            let before = operations.len();
            operations.retain(|op| !op.status.is_terminal());
            before - operations.len()
        };
        if removed > 0 {
            self.after_mutation().await;
        }
        removed
    }

    // -- internals ----------------------------------------------------------

    async fn after_mutation(&self) {
        self.persist().await;
        self.emit_queue_changed().await;
        self.notify.notify_one();
    }

    async fn persist(&self) {
        let snapshot = OperationQueueSnapshot {
            operations: self.operations.read().await.clone(),
        };
        if let Err(e) = snapshot.save().await {
            log::warn!("Failed to persist operation queue: {}", e);
        }
    }

    async fn emit_queue_changed(&self) {
        let operations = self.operations.read().await.clone();
        let _ = self
            .app_handle
            .emit("operation-queue-changed", OperationQueueChangedEvent { operations });
    }

    async fn max_parallel(&self) -> usize {
        let settings = self.deps.settings.read().await;
        settings.general.max_parallel_operations.clamp(1, 8) as usize
    }

    /// Promote due InQueue operations to Running and spawn their executors.
    async fn schedule_pending(self: &Arc<Self>) {
        let max_parallel = self.max_parallel().await;
        loop {
            let running = self
                .running_count
                .load(std::sync::atomic::Ordering::SeqCst);
            if running >= max_parallel {
                return;
            }

            let next_id = {
                let mut operations = self.operations.write().await;
                match operations
                    .iter_mut()
                    .find(|op| op.status == OperationStatus::InQueue)
                {
                    Some(op) => {
                        op.status = OperationStatus::Running;
                        op.updated_at = now_rfc3339();
                        Some(op.id.clone())
                    }
                    None => None,
                }
            };

            let Some(id) = next_id else { return };
            self.running_count
                .fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            self.persist().await;
            self.emit_queue_changed().await;

            let manager = Arc::clone(self);
            tauri::async_runtime::spawn(async move {
                manager.run_operation(&id).await;
                manager
                    .running_count
                    .fetch_sub(1, std::sync::atomic::Ordering::SeqCst);
                manager.notify.notify_one();
            });
        }
    }

    /// Execute one operation end to end and finalize its status.
    async fn run_operation(self: &Arc<Self>, id: &str) {
        let Some(op) = self
            .operations
            .read()
            .await
            .iter()
            .find(|op| op.id == id)
            .cloned()
        else {
            return;
        };

        let started_at = now_rfc3339();
        let attempt_number = op
            .attempts
            .iter()
            .filter(|attempt| !attempt.started_at.is_empty())
            .count() as u32
            + 1;

        // Cancellation channel for this run.
        let (cancel_tx, cancel_rx) = watch::channel(false);
        {
            let mut senders = self.cancel_senders.lock().await;
            senders.insert(id.to_string(), cancel_tx);
        }

        let result = self.execute_operation(&op, cancel_rx).await;

        let cancel_requested = {
            let mut senders = self.cancel_senders.lock().await;
            senders
                .remove(id)
                .map(|sender| *sender.borrow())
                .unwrap_or(false)
        };

        let (status, error, resolved_version) = match result {
            Ok(resolved) => (OperationStatus::Succeeded, None, resolved),
            Err(err) => {
                let message = err.to_string();
                if cancel_requested || message.contains("canceled by user") {
                    (OperationStatus::Canceled, Some(message), None)
                } else {
                    (OperationStatus::Failed, Some(message), None)
                }
            }
        };

        {
            let mut operations = self.operations.write().await;
            if let Some(stored) = operations.iter_mut().find(|stored| stored.id == id) {
                stored.status = status;
                stored.error = error.clone();
                if resolved_version.is_some() {
                    stored.resolved_version = resolved_version.clone();
                }
                stored.updated_at = now_rfc3339();
                // Complete the placeholder attempt from retry() when present,
                // otherwise append a fresh attempt record.
                if let Some(last) = stored
                    .attempts
                    .last_mut()
                    .filter(|attempt| attempt.started_at.is_empty())
                {
                    last.started_at = started_at.clone();
                    last.finished_at = Some(now_rfc3339());
                    last.status = status;
                    last.error = error.clone();
                } else {
                    stored.attempts.push(OperationAttempt {
                        attempt: attempt_number,
                        started_at: started_at.clone(),
                        finished_at: Some(now_rfc3339()),
                        status,
                        error: error.clone(),
                        retry_mode: None,
                    });
                }
            }
        }

        self.persist().await;
        self.emit_queue_changed().await;

        // Record history + broadcast invalidation on success.
        let success = status == OperationStatus::Succeeded;
        let provider_id = op.provider.clone().unwrap_or_default();
        let version = resolved_version
            .or(op.version.clone())
            .unwrap_or_else(|| "latest".to_string());
        let _ = match op.kind {
            OperationKind::Install => {
                HistoryManager::record_install(
                    &op.package,
                    &version,
                    &provider_id,
                    success,
                    error.clone(),
                )
                .await
            }
            OperationKind::Uninstall => {
                HistoryManager::record_uninstall(
                    &op.package,
                    &version,
                    &provider_id,
                    success,
                    error.clone(),
                )
                .await
            }
            OperationKind::Update => {
                HistoryManager::record_update(
                    &op.package,
                    "",
                    &version,
                    &provider_id,
                    success,
                    error.clone(),
                )
                .await
            }
        };

        if success {
            crate::commands::invalidation::invalidate_package_caches_and_emit(
                &self.deps.settings,
                &self.app_handle,
                match op.kind {
                    OperationKind::Install => "queue_install",
                    OperationKind::Uninstall => "queue_uninstall",
                    OperationKind::Update => "queue_update",
                },
                op.provider.clone(),
                vec![op.package.clone()],
            )
            .await;
        }
    }

    /// Run the provider call inside the ambient cancel/elevation context.
    /// Returns the resolved (installed) version when available.
    async fn execute_operation(
        &self,
        op: &Operation,
        cancel_rx: watch::Receiver<bool>,
    ) -> CogniaResult<Option<String>> {
        // Pin enforcement for updates (queue updates are explicit user
        // actions: soft pins are overridden, blocking/gating still apply).
        if op.kind == OperationKind::Update {
            let pins = self.deps.pin_store.read().await;
            let candidate = op.version.as_deref().unwrap_or("latest");
            match pins.evaluate_update(
                op.provider.as_deref().unwrap_or(""),
                &op.package,
                candidate,
                true,
            ) {
                PinDecision::BlockedHard => {
                    return Err(CogniaError::Provider(format!(
                        "'{}' is pinned (blocking); remove the pin to update",
                        op.package
                    )));
                }
                PinDecision::GatedBlocked => {
                    return Err(CogniaError::Provider(format!(
                        "'{}' is gated; version {} is outside the allowed range",
                        op.package, candidate
                    )));
                }
                _ => {}
            }
        }

        // Resolve the provider.
        let provider = {
            let registry = self.deps.registry.read().await;
            match &op.provider {
                Some(provider_id) => registry.get(provider_id).ok_or_else(|| {
                    CogniaError::ProviderNotFound(format!("Provider not found: {}", provider_id))
                })?,
                None => registry
                    .find_for_package(&op.package)
                    .await?
                    .ok_or_else(|| {
                        CogniaError::ProviderNotFound(format!(
                            "No provider found for: {}",
                            op.package
                        ))
                    })?,
            }
        };

        // Elevation wrapper, when requested.
        let elevation_prefix = if op.install_options.run_elevated == Some(true) {
            match elevation::detect_elevator().await {
                Some(elevator) => Some(elevator.prefix()),
                None => {
                    return Err(CogniaError::Provider(
                        "elevation_unavailable: no elevator (gsudo/sudo/pkexec) found on PATH"
                            .to_string(),
                    ));
                }
            }
        } else {
            None
        };

        let context = process::OperationProcessContext {
            cancel_rx,
            elevation_prefix,
        };

        // Provider progress forwarding.
        let (progress_tx, mut progress_rx) =
            tokio::sync::mpsc::channel::<crate::provider::InstallProgressEvent>(32);
        let app_handle = self.app_handle.clone();
        let operation_id = op.id.to_string();
        let forwarder = tauri::async_runtime::spawn(async move {
            while let Some(event) = progress_rx.recv().await {
                let _ = app_handle.emit(
                    "operation-progress",
                    OperationProgressEvent {
                        operation_id: operation_id.clone(),
                        package: event.package,
                        stage: format!("{:?}", event.stage).to_lowercase(),
                        progress_percent: event.progress_percent,
                        message: event.message,
                        downloaded_bytes: event.downloaded_bytes,
                        total_bytes: event.total_bytes,
                    },
                );
            }
        });

        let kind = op.kind;
        let result: CogniaResult<Option<String>> = process::with_operation_context(context, {
            let provider = Arc::clone(&provider);
            let op = op.clone();
            async move {
                match kind {
                    OperationKind::Install | OperationKind::Update => {
                        let mut request = InstallRequest {
                            name: op.package.clone(),
                            version: op.version.clone(),
                            global: op.global,
                            force: op.force || kind == OperationKind::Update,
                            ..Default::default()
                        };
                        let operation_kind = if kind == OperationKind::Update {
                            InstallOptionsOperation::Update
                        } else {
                            InstallOptionsOperation::Install
                        };
                        op.install_options
                            .apply_to_install_request(&mut request, operation_kind);

                        let receipt = provider
                            .install_with_progress(request, Some(progress_tx))
                            .await?;
                        Ok(Some(receipt.version))
                    }
                    OperationKind::Uninstall => {
                        drop(progress_tx);
                        let mut request = UninstallRequest {
                            name: op.package.clone(),
                            version: op.version.clone(),
                            force: op.force,
                            ..Default::default()
                        };
                        op.install_options.apply_to_uninstall_request(&mut request);
                        provider.uninstall(request).await?;
                        Ok(None)
                    }
                }
            }
        })
        .await;

        forwarder.abort();
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn op(id: &str, status: OperationStatus) -> Operation {
        Operation {
            id: id.to_string(),
            kind: OperationKind::Install,
            provider: Some("npm".into()),
            package: format!("pkg-{}", id),
            version: None,
            global: true,
            force: false,
            install_options: PackageInstallOptions::default(),
            status,
            error: None,
            resolved_version: None,
            attempts: Vec::new(),
            created_at: now_rfc3339(),
            updated_at: now_rfc3339(),
        }
    }

    #[test]
    fn operation_status_terminal_classification() {
        assert!(!OperationStatus::InQueue.is_terminal());
        assert!(!OperationStatus::Running.is_terminal());
        assert!(OperationStatus::Succeeded.is_terminal());
        assert!(OperationStatus::Failed.is_terminal());
        assert!(OperationStatus::Canceled.is_terminal());
        assert!(OperationStatus::Interrupted.is_terminal());
    }

    #[test]
    fn enums_serialize_snake_case() {
        assert_eq!(
            serde_json::to_string(&OperationStatus::InQueue).unwrap(),
            "\"in_queue\""
        );
        assert_eq!(
            serde_json::to_string(&RetryMode::RetryAsAdmin).unwrap(),
            "\"retry_as_admin\""
        );
        assert_eq!(
            serde_json::to_string(&OperationKind::Uninstall).unwrap(),
            "\"uninstall\""
        );
    }

    #[test]
    fn queue_changed_event_serializes_camel_case_wrapper() {
        let event = OperationQueueChangedEvent {
            operations: vec![op("1", OperationStatus::InQueue)],
        };
        let json = serde_json::to_value(&event).unwrap();
        assert!(json.get("operations").is_some());
        assert_eq!(json["operations"][0]["status"], "in_queue");
    }

    #[tokio::test]
    async fn snapshot_roundtrip_marks_running_as_interrupted() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("operation_queue.json");
        {
            let mut guard = TEST_QUEUE_PATH_OVERRIDE.lock().unwrap();
            *guard = Some(path.clone());
        }

        let snapshot = OperationQueueSnapshot {
            operations: vec![
                op("queued", OperationStatus::InQueue),
                op("running", OperationStatus::Running),
                op("done", OperationStatus::Succeeded),
            ],
        };
        snapshot.save().await.unwrap();

        let loaded = OperationQueueSnapshot::load().await.unwrap();
        assert_eq!(loaded.operations.len(), 3);
        assert_eq!(loaded.operations[0].status, OperationStatus::InQueue);
        assert_eq!(loaded.operations[1].status, OperationStatus::Interrupted);
        assert!(loaded.operations[1]
            .error
            .as_deref()
            .unwrap_or("")
            .contains("interrupted"));
        assert_eq!(loaded.operations[2].status, OperationStatus::Succeeded);

        {
            let mut guard = TEST_QUEUE_PATH_OVERRIDE.lock().unwrap();
            *guard = None;
        }
    }

    #[tokio::test]
    async fn snapshot_save_trims_old_terminal_entries() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("operation_queue.json");
        {
            let mut guard = TEST_QUEUE_PATH_OVERRIDE.lock().unwrap();
            *guard = Some(path.clone());
        }

        let mut operations = Vec::new();
        for index in 0..(MAX_FINISHED_RETAINED + 50) {
            operations.push(op(&format!("done-{}", index), OperationStatus::Succeeded));
        }
        operations.push(op("pending", OperationStatus::InQueue));

        OperationQueueSnapshot { operations }.save().await.unwrap();
        let loaded = OperationQueueSnapshot::load().await.unwrap();

        let finished = loaded
            .operations
            .iter()
            .filter(|op| op.status.is_terminal())
            .count();
        assert_eq!(finished, MAX_FINISHED_RETAINED);
        // Pending entries are never trimmed.
        assert!(loaded.operations.iter().any(|op| op.id == "pending"));
        // The NEWEST terminal entries are retained.
        assert!(loaded.operations.iter().any(|op| op.id == "done-249"));
        assert!(!loaded.operations.iter().any(|op| op.id == "done-0"));

        {
            let mut guard = TEST_QUEUE_PATH_OVERRIDE.lock().unwrap();
            *guard = None;
        }
    }
}
