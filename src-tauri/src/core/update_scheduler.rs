//! Background scheduled package-update checks (UniGetUI model).
//!
//! A tokio task spawned at startup (lib.rs setup, alongside
//! `cache_cleanup_task`) that periodically runs the SAME update-check
//! implementation as the `check_updates` command
//! (`commands::batch::run_update_check`) — zero logic duplication.
//!
//! - Interval comes from `updates.package_check_interval_minutes`
//!   (15-1440, default 60); the `updates.scheduled_package_checks` toggle is
//!   re-read every cycle so flipping it takes effect without a restart.
//! - Failure backoff: 10 minutes doubling per consecutive failure, capped at
//!   6 hours (UniGetUI's success-60/failure-10 pattern, generalized).
//! - Results are broadcast as an `update-check-completed` event (the GUI
//!   syncs its store from it) and mirrored to the tray's update badge.
//! - Notifications respect `updates.notify_package_updates` and the
//!   fingerprint deduplication in [`crate::core::update_notify`] — only
//!   actionable updates count (pins/ignores are already bucketed out by the
//!   check itself).

use crate::commands::batch::run_update_check;
use crate::commands::package::{SharedRegistry, SharedSettings};
use crate::core::package_pins::SharedPinStore;
use crate::core::update_notify::{update_fingerprint, UpdateNotifyState};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Event carrying the full `UpdateCheckSummary` after a background check.
pub const UPDATE_CHECK_COMPLETED_EVENT: &str = "update-check-completed";

/// Poll cadence while the feature is disabled (cheap settings re-read).
const DISABLED_POLL: Duration = Duration::from_secs(60);
/// First-failure backoff delay.
const FAILURE_BASE: Duration = Duration::from_secs(10 * 60);
/// Failure backoff ceiling.
const FAILURE_CAP: Duration = Duration::from_secs(6 * 60 * 60);

/// Next sleep before another check: the configured interval after a success,
/// exponential backoff (10min × 2^(n-1), capped at 6h) after failures.
pub fn next_delay(success: bool, consecutive_failures: u32, interval: Duration) -> Duration {
    if success {
        return interval;
    }
    let exponent = consecutive_failures.saturating_sub(1).min(6);
    let backoff = FAILURE_BASE.saturating_mul(2u32.saturating_pow(exponent));
    backoff.min(FAILURE_CAP).min(interval.max(FAILURE_BASE))
}

/// Long-running background task. Never panics; logs and backs off on errors.
pub async fn scheduled_update_check_task(
    app: AppHandle,
    registry: SharedRegistry,
    settings: SharedSettings,
    pin_store: SharedPinStore,
) {
    let mut consecutive_failures: u32 = 0;
    let mut sleep_for = DISABLED_POLL;

    loop {
        tokio::time::sleep(sleep_for).await;

        // Settings are re-read every cycle so toggling takes effect live.
        let (enabled, interval_minutes, notify_enabled) = {
            let s = settings.read().await;
            (
                s.updates.scheduled_package_checks,
                s.updates.clamped_package_check_interval_minutes(),
                s.updates.notify_package_updates,
            )
        };
        let interval = Duration::from_secs(u64::from(interval_minutes) * 60);

        if !enabled {
            consecutive_failures = 0;
            sleep_for = DISABLED_POLL;
            continue;
        }

        match run_update_check(
            registry.clone(),
            settings.clone(),
            pin_store.clone(),
            app.clone(),
            None,
            None,
        )
        .await
        {
            Ok(summary) => {
                consecutive_failures = 0;
                sleep_for = next_delay(true, 0, interval);

                let actionable: Vec<(String, String, String)> = summary
                    .updates
                    .iter()
                    .map(|update| {
                        (
                            update.provider.clone(),
                            update.name.clone(),
                            update.latest_version.clone(),
                        )
                    })
                    .collect();
                log::info!(
                    "Scheduled update check: {} actionable update(s), {} pinned, {} ignored",
                    actionable.len(),
                    summary.pinned.len(),
                    summary.ignored.len()
                );

                // Broadcast so the GUI store syncs without polling.
                let _ = app.emit(UPDATE_CHECK_COMPLETED_EVENT, &summary);

                sync_tray_update_badge(&app, !actionable.is_empty()).await;

                if notify_enabled {
                    notify_if_changed(&app, &actionable).await;
                }
            }
            Err(err) => {
                consecutive_failures = consecutive_failures.saturating_add(1);
                sleep_for = next_delay(false, consecutive_failures, interval);
                log::warn!(
                    "Scheduled update check failed ({} consecutive): {} — next attempt in {}s",
                    consecutive_failures,
                    err,
                    sleep_for.as_secs()
                );
            }
        }
    }
}

/// Mirror the actionable-updates state onto the tray badge.
async fn sync_tray_update_badge(app: &AppHandle, has_updates: bool) {
    if let Some(tray_state) = app.try_state::<crate::tray::SharedTrayState>() {
        {
            let mut guard = tray_state.write().await;
            guard.has_update = has_updates;
        }
        if let Err(err) = crate::tray::refresh_tray_visual_state(app) {
            log::debug!("Tray badge refresh failed: {}", err);
        }
    }
}

/// Send a system notification when the actionable update set changed since
/// the last notification (fingerprint dedup — never stacks repeats).
async fn notify_if_changed(app: &AppHandle, actionable: &[(String, String, String)]) {
    use tauri_plugin_notification::NotificationExt;

    let fingerprint = update_fingerprint(actionable);
    let mut state = match UpdateNotifyState::load().await {
        Ok(state) => state,
        Err(err) => {
            log::warn!("Could not load update-notify state: {}", err);
            return;
        }
    };
    if !state.should_notify(&fingerprint, !actionable.is_empty()) {
        // Persist the cleared state when everything got updated.
        let _ = state.save().await;
        return;
    }
    if let Err(err) = state.save().await {
        log::warn!("Could not persist update-notify state: {}", err);
    }

    let language = match app.try_state::<crate::tray::SharedTrayState>() {
        Some(tray_state) => tray_state.read().await.language,
        None => crate::tray::TrayLanguage::En,
    };
    let (title, body) = notification_text(language, actionable);

    if let Err(err) = app.notification().builder().title(&title).body(&body).show() {
        log::warn!("Could not send update notification: {}", err);
    }
}

/// Bilingual notification text following the tray's language setting.
fn notification_text(
    language: crate::tray::TrayLanguage,
    actionable: &[(String, String, String)],
) -> (String, String) {
    let preview: Vec<String> = actionable
        .iter()
        .take(3)
        .map(|(_, name, latest)| format!("{} → {}", name, latest))
        .collect();
    let more = actionable.len().saturating_sub(preview.len());

    match language {
        crate::tray::TrayLanguage::Zh => {
            let title = format!("发现 {} 个软件包更新", actionable.len());
            let mut body = preview.join("，");
            if more > 0 {
                body.push_str(&format!(" 等 {} 个", more));
            }
            (title, body)
        }
        crate::tray::TrayLanguage::En => {
            let title = format!(
                "{} package update{} available",
                actionable.len(),
                if actionable.len() == 1 { "" } else { "s" }
            );
            let mut body = preview.join(", ");
            if more > 0 {
                body.push_str(&format!(" and {} more", more));
            }
            (title, body)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn next_delay_success_uses_interval() {
        let interval = Duration::from_secs(3600);
        assert_eq!(next_delay(true, 0, interval), interval);
        assert_eq!(next_delay(true, 5, interval), interval);
    }

    #[test]
    fn next_delay_failure_backs_off_exponentially_with_cap() {
        let interval = Duration::from_secs(24 * 3600); // large so the cap rules
        assert_eq!(next_delay(false, 1, interval), Duration::from_secs(600));
        assert_eq!(next_delay(false, 2, interval), Duration::from_secs(1200));
        assert_eq!(next_delay(false, 3, interval), Duration::from_secs(2400));
        // Cap at 6 hours regardless of failure count.
        assert_eq!(
            next_delay(false, 20, interval),
            Duration::from_secs(6 * 3600)
        );
    }

    #[test]
    fn next_delay_failure_never_exceeds_a_longer_configured_interval_floor() {
        // With a short interval, backoff is still allowed to reach the base
        // (never waits LESS than 10 minutes between failed retries).
        let interval = Duration::from_secs(15 * 60);
        assert_eq!(next_delay(false, 1, interval), Duration::from_secs(600));
        // ...but never longer than max(interval, base).
        assert_eq!(next_delay(false, 6, interval), Duration::from_secs(900));
    }

    #[test]
    fn notification_text_localizes_and_truncates() {
        let updates = vec![
            ("npm".to_string(), "typescript".to_string(), "5.5.0".to_string()),
            ("pip".to_string(), "requests".to_string(), "2.32.0".to_string()),
            ("cargo".to_string(), "ripgrep".to_string(), "14.1.0".to_string()),
            ("brew".to_string(), "jq".to_string(), "1.7".to_string()),
        ];

        let (en_title, en_body) = notification_text(crate::tray::TrayLanguage::En, &updates);
        assert!(en_title.contains("4 package updates"));
        assert!(en_body.contains("typescript → 5.5.0"));
        assert!(en_body.contains("and 1 more"));

        let (zh_title, zh_body) = notification_text(crate::tray::TrayLanguage::Zh, &updates);
        assert!(zh_title.contains("4 个软件包更新"));
        assert!(zh_body.contains("等 1 个"));

        let single = vec![("npm".to_string(), "ts".to_string(), "1.0".to_string())];
        let (single_title, _) = notification_text(crate::tray::TrayLanguage::En, &single);
        assert!(single_title.contains("1 package update available"));
    }
}
