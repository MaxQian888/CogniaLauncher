//! Bridge between package installs and the DownloadManager.
//!
//! Scope (honest): only providers whose installs consist of fetching an
//! artifact OURSELVES (github releases — the provider's install convention
//! is "download the matched asset into `<cognia>/packages/<name>/<tag>/`").
//! CLI-mediated providers (npm / pip / winget / …) download inside their own
//! tooling and never pass bytes through us — they cannot be routed through
//! the download manager and are reported as not-delegated.
//!
//! Flow: `package_install_with_download` resolves the release asset; when
//! its size exceeds `general.package_download_threshold_mb`, the fetch is
//! delegated to the DownloadManager as a tagged task (pause / resume / speed
//! limits / retries for free). The download event loop forwards tagged
//! events here, which maps them onto package-level progress events
//! (`DownloadEvent` → `InstallProgress`-shaped payloads), records install
//! history on completion, and broadcasts cache invalidation.

use crate::download::{DownloadEvent, DownloadTask};
use crate::error::CogniaResult;
use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter};

/// Tag marking a download task as a delegated package install.
pub const PACKAGE_INSTALL_TAG: &str = "package-install";

/// Metadata keys carried on delegated tasks.
pub const META_PACKAGE_NAME: &str = "package_name";
pub const META_PACKAGE_VERSION: &str = "package_version";
pub const META_PACKAGE_PROVIDER: &str = "package_provider";

/// Events the frontend listens to for inline package-row progress.
pub const PACKAGE_DOWNLOAD_PROGRESS_EVENT: &str = "package-download-progress";
pub const PACKAGE_DOWNLOAD_COMPLETED_EVENT: &str = "package-download-completed";
pub const PACKAGE_DOWNLOAD_FAILED_EVENT: &str = "package-download-failed";

/// Result of asking for download delegation.
#[derive(Debug, Clone, Serialize)]
pub struct PackageDownloadDelegation {
    /// True when the install was handed to the download manager; false means
    /// the caller should run the regular install path.
    pub delegated: bool,
    /// Why delegation did not happen (provider not self-download, below
    /// threshold, …) — informational, not an error.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub task_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total_bytes: Option<u64>,
    /// Resolved version (release tag) when delegated.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
}

impl PackageDownloadDelegation {
    pub fn not_delegated(reason: impl Into<String>) -> Self {
        Self {
            delegated: false,
            reason: Some(reason.into()),
            task_id: None,
            total_bytes: None,
            version: None,
        }
    }
}

/// Package-scoped progress payload (camelCase for the frontend).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageDownloadProgressEvent {
    pub task_id: String,
    pub package: String,
    pub provider: String,
    pub version: String,
    pub percent: f64,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub speed_bps: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// Build the tagged download task for a delegated package install. The
/// destination follows the github provider's install convention so a
/// completed download IS the completed install.
#[allow(clippy::too_many_arguments)]
pub fn build_package_download_task(
    url: String,
    destination: PathBuf,
    display_name: String,
    package_name: &str,
    version: &str,
    provider: &str,
    headers: HashMap<String, String>,
    repo: Option<String>,
) -> DownloadTask {
    let mut task = DownloadTask::new(url, destination, display_name);
    task.provider = Some(provider.to_string());
    task.headers = headers;
    task.tags.push(PACKAGE_INSTALL_TAG.to_string());
    task.metadata
        .insert(META_PACKAGE_NAME.to_string(), package_name.to_string());
    task.metadata
        .insert(META_PACKAGE_VERSION.to_string(), version.to_string());
    task.metadata
        .insert(META_PACKAGE_PROVIDER.to_string(), provider.to_string());
    task.source_descriptor = Some(crate::download::SourceDescriptor {
        kind: crate::download::SourceKind::GithubReleaseAsset,
        provider: Some(provider.to_string()),
        repo,
        release_tag: Some(version.to_string()),
        ..Default::default()
    });
    task
}

/// Package metadata of a delegated task (`None` for ordinary downloads).
pub fn package_metadata(task: &DownloadTask) -> Option<(String, String, String)> {
    if !task.tags.iter().any(|tag| tag == PACKAGE_INSTALL_TAG) {
        return None;
    }
    Some((
        task.metadata.get(META_PACKAGE_NAME)?.clone(),
        task.metadata
            .get(META_PACKAGE_VERSION)
            .cloned()
            .unwrap_or_default(),
        task.metadata
            .get(META_PACKAGE_PROVIDER)
            .cloned()
            .unwrap_or_default(),
    ))
}

/// Forward a download event for a DELEGATED package task to the package
/// surfaces. Called from the download manager's event loop; non-package
/// tasks must be filtered out by the caller via [`package_metadata`].
pub async fn handle_package_download_event(
    app: &AppHandle,
    task: &DownloadTask,
    event: &DownloadEvent,
) -> CogniaResult<()> {
    let Some((package, version, provider)) = package_metadata(task) else {
        return Ok(());
    };

    match event {
        DownloadEvent::TaskProgress { task_id, progress } => {
            let _ = app.emit(
                PACKAGE_DOWNLOAD_PROGRESS_EVENT,
                &PackageDownloadProgressEvent {
                    task_id: task_id.clone(),
                    package,
                    provider,
                    version,
                    percent: f64::from(progress.percent),
                    downloaded_bytes: progress.downloaded_bytes,
                    total_bytes: progress.total_bytes,
                    speed_bps: progress.speed,
                    error: None,
                },
            );
        }
        DownloadEvent::TaskCompleted { task_id } => {
            // The artifact landed at the provider's install path — the
            // install is complete. Record history like the direct path does.
            let _ = crate::core::HistoryManager::record_install(
                &package, &version, &provider, true, None,
            )
            .await;
            let _ = app.emit(
                PACKAGE_DOWNLOAD_COMPLETED_EVENT,
                &PackageDownloadProgressEvent {
                    task_id: task_id.clone(),
                    package: package.clone(),
                    provider: provider.clone(),
                    version,
                    percent: 100.0,
                    downloaded_bytes: task.progress.downloaded_bytes,
                    total_bytes: task.progress.total_bytes,
                    speed_bps: 0.0,
                    error: None,
                },
            );
            if let Some(settings) =
                tauri::Manager::try_state::<crate::commands::package::SharedSettings>(app)
            {
                crate::commands::invalidation::invalidate_package_caches_and_emit(
                    settings.inner(),
                    app,
                    "package_install_with_download",
                    Some(provider),
                    vec![package],
                )
                .await;
            }
        }
        DownloadEvent::TaskFailed { task_id, error, .. } => {
            let _ = crate::core::HistoryManager::record_install(
                &package,
                &version,
                &provider,
                false,
                Some(error.clone()),
            )
            .await;
            let _ = app.emit(
                PACKAGE_DOWNLOAD_FAILED_EVENT,
                &PackageDownloadProgressEvent {
                    task_id: task_id.clone(),
                    package,
                    provider,
                    version,
                    percent: f64::from(task.progress.percent),
                    downloaded_bytes: task.progress.downloaded_bytes,
                    total_bytes: task.progress.total_bytes,
                    speed_bps: 0.0,
                    error: Some(error.clone()),
                },
            );
        }
        _ => {}
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_task() -> DownloadTask {
        build_package_download_task(
            "https://example.com/tool.zip".to_string(),
            PathBuf::from("D:/pkg/tool/v1/tool.zip"),
            "tool v1".to_string(),
            "owner/tool",
            "v1.0.0",
            "github",
            HashMap::from([("Authorization".to_string(), "Bearer x".to_string())]),
            Some("owner/tool".to_string()),
        )
    }

    #[test]
    fn build_task_carries_tag_metadata_and_headers() {
        let task = sample_task();
        assert!(task.tags.contains(&PACKAGE_INSTALL_TAG.to_string()));
        assert_eq!(
            task.metadata.get(META_PACKAGE_NAME).map(String::as_str),
            Some("owner/tool")
        );
        assert_eq!(
            task.metadata.get(META_PACKAGE_VERSION).map(String::as_str),
            Some("v1.0.0")
        );
        assert_eq!(task.provider.as_deref(), Some("github"));
        assert!(task.headers.contains_key("Authorization"));
        let descriptor = task.source_descriptor.as_ref().unwrap();
        assert_eq!(descriptor.repo.as_deref(), Some("owner/tool"));
        assert_eq!(descriptor.release_tag.as_deref(), Some("v1.0.0"));
    }

    #[test]
    fn package_metadata_requires_the_tag() {
        let tagged = sample_task();
        let (name, version, provider) = package_metadata(&tagged).unwrap();
        assert_eq!(name, "owner/tool");
        assert_eq!(version, "v1.0.0");
        assert_eq!(provider, "github");

        let plain = DownloadTask::new(
            "https://example.com/x".to_string(),
            PathBuf::from("x"),
            "x".to_string(),
        );
        assert!(package_metadata(&plain).is_none());
    }

    #[test]
    fn delegation_helpers() {
        let skipped = PackageDownloadDelegation::not_delegated("below threshold");
        assert!(!skipped.delegated);
        assert_eq!(skipped.reason.as_deref(), Some("below threshold"));
        assert!(skipped.task_id.is_none());
    }
}
