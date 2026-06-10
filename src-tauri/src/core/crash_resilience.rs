//! Crash resilience: session lifecycle markers, abnormal-exit detection,
//! crash-loop counting and the safe-mode latch.
//!
//! Everything in this module is synchronous file I/O with no Tauri or tokio
//! dependencies so it can be called from the panic hook (where the async
//! runtime may already be dead) as well as from `setup()`.
//!
//! State files live next to `pending-crashes.json` under the Cognia dir:
//! - `sessions/<session_id>.json` — one marker per live app session
//! - `crash-history.json` — recent crash events + safe-mode latch

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// A crash this many seconds (or fewer) after session start counts as a
/// "startup crash" for crash-loop detection.
pub const STARTUP_CRASH_WINDOW_SECS: u64 = 60;
/// Consecutive startup crashes required to latch safe mode.
pub const SAFE_MODE_THRESHOLD: usize = 3;
/// Maximum crash events retained in the history file.
pub const CRASH_HISTORY_KEEP: usize = 50;
/// Running this long without crashing resets the consecutive-crash counter.
pub const STABLE_RUN_RESET_SECS: u64 = 60;
/// Sentinel returned when the elapsed-seconds estimate is unavailable.
/// Far above the startup window, so it never counts toward the crash loop.
pub const ELAPSED_UNKNOWN: u64 = u64::MAX;

const MARKER_SCHEMA_VERSION: u8 = 1;
const HISTORY_SCHEMA_VERSION: u8 = 1;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/// Persisted per-session marker. Present on disk while a session is alive;
/// a leftover marker whose PID is dead means the session exited abnormally.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionMarker {
    pub schema_version: u8,
    pub session_id: String,
    pub pid: u32,
    /// RFC3339 local timestamp (human-readable).
    pub started_at: String,
    /// Wall-clock epoch seconds for elapsed-time math.
    pub started_at_epoch_secs: u64,
    pub app_version: String,
    /// Base name of this session's log file (without `.log` extension),
    /// matching the name passed to tauri-plugin-log's `LogDir` target.
    pub session_log_file_name: String,
}

/// Handle for the current session's marker; managed in Tauri state so the
/// exit handler can remove the marker on clean shutdown.
#[derive(Debug)]
pub struct SessionGuard {
    pub marker: SessionMarker,
    pub marker_path: PathBuf,
}

/// A previous session that terminated without removing its marker.
#[derive(Debug, Clone)]
pub struct AbnormalExit {
    pub marker: SessionMarker,
    /// Estimated seconds between session start and death (from the session
    /// log file's mtime), or [`ELAPSED_UNKNOWN`] when no estimate exists.
    pub seconds_since_session_start: u64,
}

/// Crash origin recorded into the history file. The string forms match the
/// `source` values used by the pending-crash pipeline in `diagnostic.rs`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CrashSource {
    Panic,
    FrontendFatal,
    AbnormalExit,
}

impl CrashSource {
    pub fn as_str(&self) -> &'static str {
        match self {
            CrashSource::Panic => "rust-panic-hook",
            CrashSource::FrontendFatal => "frontend-runtime",
            CrashSource::AbnormalExit => "abnormal-exit",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashHistoryEvent {
    pub timestamp: String,
    pub source: String,
    pub seconds_since_session_start: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub session_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CrashHistory {
    pub schema_version: u8,
    pub events: Vec<CrashHistoryEvent>,
    pub consecutive_startup_crashes: usize,
    pub safe_mode_latched: bool,
    pub last_reset_at: Option<String>,
}

impl Default for CrashHistory {
    fn default() -> Self {
        Self {
            schema_version: HISTORY_SCHEMA_VERSION,
            events: Vec::new(),
            consecutive_startup_crashes: 0,
            safe_mode_latched: false,
            last_reset_at: None,
        }
    }
}

/// Safe-mode state surfaced to the frontend via `diagnostic_get_safe_mode_state`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SafeModeState {
    pub active: bool,
    pub consecutive_startup_crashes: usize,
}

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

fn cognia_dir() -> PathBuf {
    crate::platform::fs::get_cognia_dir().unwrap_or_else(|| PathBuf::from(".CogniaLauncher"))
}

pub fn sessions_dir() -> PathBuf {
    cognia_dir().join("sessions")
}

pub fn crash_history_path() -> PathBuf {
    cognia_dir().join("crash-history.json")
}

// ---------------------------------------------------------------------------
// Session marker lifecycle
// ---------------------------------------------------------------------------

fn now_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn write_json_atomic<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("create dir failed: {e}"))?;
    }
    let json =
        serde_json::to_string_pretty(value).map_err(|e| format!("serialize failed: {e}"))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| format!("write failed: {e}"))?;
    // Windows rename does not replace; remove a stale target first (best effort).
    let _ = fs::remove_file(path);
    fs::rename(&tmp, path).map_err(|e| format!("rename failed: {e}"))
}

/// Write the session marker for the current process. Failure is degraded to a
/// warning: the session simply will not be detectable as an abnormal exit.
pub fn begin_session(app_version: &str, session_log_file_name: &str) -> SessionGuard {
    begin_session_in_dir(&sessions_dir(), app_version, session_log_file_name)
}

fn begin_session_in_dir(
    dir: &Path,
    app_version: &str,
    session_log_file_name: &str,
) -> SessionGuard {
    let marker = SessionMarker {
        schema_version: MARKER_SCHEMA_VERSION,
        session_id: uuid::Uuid::new_v4().to_string(),
        pid: std::process::id(),
        started_at: chrono::Local::now().to_rfc3339(),
        started_at_epoch_secs: now_epoch_secs(),
        app_version: app_version.to_string(),
        session_log_file_name: session_log_file_name.to_string(),
    };
    let marker_path = dir.join(format!("{}.json", marker.session_id));
    if let Err(e) = write_json_atomic(&marker_path, &marker) {
        log::warn!("Failed to write session marker {}: {e}", marker_path.display());
    }
    SessionGuard {
        marker,
        marker_path,
    }
}

/// Remove the marker on clean shutdown. Tolerates a missing file.
pub fn end_session_clean(guard: &SessionGuard) {
    if let Err(e) = fs::remove_file(&guard.marker_path) {
        if e.kind() != std::io::ErrorKind::NotFound {
            log::warn!(
                "Failed to remove session marker {}: {e}",
                guard.marker_path.display()
            );
        }
    }
}

// ---------------------------------------------------------------------------
// Abnormal-exit detection
// ---------------------------------------------------------------------------

/// True when a process with `pid` exists AND looks like this launcher binary.
/// The name check guards against PID reuse by unrelated processes.
fn is_our_process_alive(pid: u32) -> bool {
    use sysinfo::{Pid, ProcessesToUpdate, System};

    let mut sys = System::new();
    let target = Pid::from_u32(pid);
    sys.refresh_processes(ProcessesToUpdate::Some(&[target]), true);
    let Some(process) = sys.process(target) else {
        return false;
    };

    let our_name = std::env::current_exe()
        .ok()
        .and_then(|p| p.file_stem().map(|s| s.to_string_lossy().to_lowercase()));
    match our_name {
        Some(name) if !name.is_empty() => process
            .name()
            .to_string_lossy()
            .to_lowercase()
            .contains(&name),
        // Cannot determine our own name — be conservative and treat any live
        // PID as alive so concurrent instances are never reaped.
        _ => true,
    }
}

/// Scan leftover session markers, remove stale ones and return them as
/// abnormal exits. Markers belonging to live launcher processes (concurrent
/// instances) and the current session are left untouched.
pub fn scan_and_reap_stale_markers(current_pid: u32) -> Vec<AbnormalExit> {
    scan_and_reap_stale_markers_in_dir(&sessions_dir(), current_pid, is_our_process_alive)
}

fn scan_and_reap_stale_markers_in_dir(
    dir: &Path,
    current_pid: u32,
    is_alive: impl Fn(u32) -> bool,
) -> Vec<AbnormalExit> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };

    let mut abnormal = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };
        let Ok(marker) = serde_json::from_str::<SessionMarker>(&content) else {
            // Unparseable marker: remove so it cannot accumulate forever.
            let _ = fs::remove_file(&path);
            continue;
        };
        if marker.pid == current_pid || is_alive(marker.pid) {
            continue;
        }

        let seconds = estimate_abnormal_exit_elapsed(&marker, &path);
        // Remove first (tolerating races with concurrent instances) so a
        // failure later in report generation cannot re-report this session.
        let _ = fs::remove_file(&path);
        abnormal.push(AbnormalExit {
            marker,
            seconds_since_session_start: seconds,
        });
    }
    abnormal
}

/// Estimate how long the dead session ran. The session log file's mtime is
/// the best available proxy for time-of-death; the marker's own mtime is NOT
/// usable (it is written once at session start). Falls back to
/// [`ELAPSED_UNKNOWN`] so unestimatable exits never trigger safe mode.
fn estimate_abnormal_exit_elapsed(marker: &SessionMarker, marker_path: &Path) -> u64 {
    if let Some(mtime) = find_session_log_mtime_epoch(&marker.session_log_file_name) {
        return mtime.saturating_sub(marker.started_at_epoch_secs);
    }
    // No log file (e.g. debug build without the log plugin): fall back to the
    // marker's mtime only to detect near-instant deaths, where start ≈ death.
    if let Some(mtime) = file_mtime_epoch(marker_path) {
        let elapsed = mtime.saturating_sub(marker.started_at_epoch_secs);
        if elapsed <= 1 {
            return ELAPSED_UNKNOWN;
        }
    }
    ELAPSED_UNKNOWN
}

fn file_mtime_epoch(path: &Path) -> Option<u64> {
    fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
}

fn find_session_log_mtime_epoch(session_log_file_name: &str) -> Option<u64> {
    if session_log_file_name.is_empty() {
        return None;
    }
    for dir in crate::commands::diagnostic::collect_log_dir_candidates() {
        for suffix in [".log", ".log.gz"] {
            let candidate = dir.join(format!("{session_log_file_name}{suffix}"));
            if let Some(mtime) = file_mtime_epoch(&candidate) {
                return Some(mtime);
            }
        }
    }
    None
}

// ---------------------------------------------------------------------------
// Crash history + safe-mode latch
// ---------------------------------------------------------------------------

fn read_history_from(path: &Path) -> CrashHistory {
    let Ok(content) = fs::read_to_string(path) else {
        return CrashHistory::default();
    };
    serde_json::from_str(&content).unwrap_or_default()
}

fn write_history_to(path: &Path, history: &CrashHistory) {
    if let Err(e) = write_json_atomic(path, history) {
        // May run inside the panic hook — avoid log macros that could recurse.
        eprintln!("Failed to write crash history {}: {e}", path.display());
    }
}

fn apply_crash_event(
    history: &mut CrashHistory,
    source: CrashSource,
    seconds_since_session_start: u64,
    session_id: Option<String>,
) {
    history.events.push(CrashHistoryEvent {
        timestamp: chrono::Local::now().to_rfc3339(),
        source: source.as_str().to_string(),
        seconds_since_session_start,
        session_id,
    });
    let overflow = history.events.len().saturating_sub(CRASH_HISTORY_KEEP);
    if overflow > 0 {
        history.events.drain(..overflow);
    }

    if seconds_since_session_start <= STARTUP_CRASH_WINDOW_SECS {
        history.consecutive_startup_crashes += 1;
        if history.consecutive_startup_crashes >= SAFE_MODE_THRESHOLD {
            history.safe_mode_latched = true;
        }
    } else {
        // A crash after a healthy run breaks the consecutive streak but does
        // not clear an already-latched safe mode.
        history.consecutive_startup_crashes = 0;
    }
}

/// Record a crash into the history file and update the safe-mode latch.
/// Pure synchronous file I/O — callable from the panic hook.
pub fn record_crash_event(
    source: CrashSource,
    seconds_since_session_start: u64,
    session_id: Option<String>,
) {
    let path = crash_history_path();
    let mut history = read_history_from(&path);
    apply_crash_event(&mut history, source, seconds_since_session_start, session_id);
    write_history_to(&path, &history);
}

/// Seconds since the current process's session marker was written, located by
/// PID. Returns [`ELAPSED_UNKNOWN`] when the marker cannot be found so the
/// crash is conservatively treated as a non-startup crash.
pub fn seconds_since_session_start() -> u64 {
    seconds_since_session_start_in_dir(&sessions_dir(), std::process::id(), now_epoch_secs())
}

fn seconds_since_session_start_in_dir(dir: &Path, pid: u32, now_epoch: u64) -> u64 {
    let Ok(entries) = fs::read_dir(dir) else {
        return ELAPSED_UNKNOWN;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };
        let Ok(marker) = serde_json::from_str::<SessionMarker>(&content) else {
            continue;
        };
        if marker.pid == pid {
            let elapsed = now_epoch.saturating_sub(marker.started_at_epoch_secs);
            // Guard against wall-clock jumps producing absurd values.
            if elapsed > 60 * 60 * 24 * 365 {
                return ELAPSED_UNKNOWN;
            }
            return elapsed;
        }
    }
    ELAPSED_UNKNOWN
}

/// Whether this launch should run in safe mode (the latch was set by a
/// previous crash loop and has not been cleared).
pub fn should_enter_safe_mode() -> bool {
    read_history_from(&crash_history_path()).safe_mode_latched
}

/// Current safe-mode state for the frontend.
pub fn get_safe_mode_state(active: bool) -> SafeModeState {
    let history = read_history_from(&crash_history_path());
    SafeModeState {
        active,
        consecutive_startup_crashes: history.consecutive_startup_crashes,
    }
}

/// Clear the safe-mode latch and the consecutive-crash counter. Called from
/// the explicit "restore normal startup" action.
pub fn reset_crash_counter() {
    let path = crash_history_path();
    let mut history = read_history_from(&path);
    history.consecutive_startup_crashes = 0;
    history.safe_mode_latched = false;
    history.last_reset_at = Some(chrono::Local::now().to_rfc3339());
    write_history_to(&path, &history);
}

/// Record a stable run: resets the consecutive-crash counter. The safe-mode
/// latch is intentionally kept when safe mode is active — a stable run with
/// risky phases skipped proves nothing about normal startup, so only the
/// explicit restore action clears it then.
pub fn mark_stable_run(safe_mode_active: bool) {
    let path = crash_history_path();
    let mut history = read_history_from(&path);
    history.consecutive_startup_crashes = 0;
    if !safe_mode_active {
        history.safe_mode_latched = false;
    }
    write_history_to(&path, &history);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn marker_with(pid: u32, started_at_epoch_secs: u64) -> SessionMarker {
        SessionMarker {
            schema_version: MARKER_SCHEMA_VERSION,
            session_id: uuid::Uuid::new_v4().to_string(),
            pid,
            started_at: chrono::Local::now().to_rfc3339(),
            started_at_epoch_secs,
            app_version: "0.0.0-test".to_string(),
            session_log_file_name: String::new(),
        }
    }

    #[test]
    fn begin_session_writes_marker_and_end_session_removes_it() {
        let dir = tempdir().unwrap();
        let guard = begin_session_in_dir(dir.path(), "1.2.3", "2026-06-07_10-00-00");

        assert!(guard.marker_path.exists(), "marker file should be written");
        let content = fs::read_to_string(&guard.marker_path).unwrap();
        let parsed: SessionMarker = serde_json::from_str(&content).unwrap();
        assert_eq!(parsed.pid, std::process::id());
        assert_eq!(parsed.app_version, "1.2.3");
        assert_eq!(parsed.session_log_file_name, "2026-06-07_10-00-00");
        assert_eq!(parsed.session_id, guard.marker.session_id);

        end_session_clean(&guard);
        assert!(!guard.marker_path.exists(), "marker should be removed");
        // Removing twice must not panic.
        end_session_clean(&guard);
    }

    #[test]
    fn scan_skips_current_pid_and_live_processes() {
        let dir = tempdir().unwrap();
        let own = marker_with(std::process::id(), now_epoch_secs());
        let live = marker_with(99_991, now_epoch_secs());
        write_json_atomic(&dir.path().join("own.json"), &own).unwrap();
        write_json_atomic(&dir.path().join("live.json"), &live).unwrap();

        let abnormal =
            scan_and_reap_stale_markers_in_dir(dir.path(), std::process::id(), |_| true);
        assert!(abnormal.is_empty());
        assert!(dir.path().join("own.json").exists());
        assert!(dir.path().join("live.json").exists());
    }

    #[test]
    fn scan_reaps_dead_markers_and_removes_files() {
        let dir = tempdir().unwrap();
        let dead = marker_with(99_992, now_epoch_secs());
        let dead_path = dir.path().join("dead.json");
        write_json_atomic(&dead_path, &dead).unwrap();

        let abnormal =
            scan_and_reap_stale_markers_in_dir(dir.path(), std::process::id(), |_| false);
        assert_eq!(abnormal.len(), 1);
        assert_eq!(abnormal[0].marker.session_id, dead.session_id);
        assert!(!dead_path.exists(), "stale marker should be reaped");
    }

    #[test]
    fn scan_removes_unparseable_markers() {
        let dir = tempdir().unwrap();
        let bogus = dir.path().join("bogus.json");
        fs::write(&bogus, "not json").unwrap();

        let abnormal =
            scan_and_reap_stale_markers_in_dir(dir.path(), std::process::id(), |_| false);
        assert!(abnormal.is_empty());
        assert!(!bogus.exists(), "unparseable marker should be removed");
    }

    #[test]
    fn scan_of_missing_dir_returns_empty() {
        let dir = tempdir().unwrap();
        let missing = dir.path().join("nope");
        let abnormal = scan_and_reap_stale_markers_in_dir(&missing, 1, |_| false);
        assert!(abnormal.is_empty());
    }

    #[test]
    fn startup_crashes_below_threshold_do_not_latch() {
        let mut history = CrashHistory::default();
        apply_crash_event(&mut history, CrashSource::Panic, 5, None);
        apply_crash_event(&mut history, CrashSource::AbnormalExit, 10, None);
        assert_eq!(history.consecutive_startup_crashes, 2);
        assert!(!history.safe_mode_latched);
    }

    #[test]
    fn third_consecutive_startup_crash_latches_safe_mode() {
        let mut history = CrashHistory::default();
        apply_crash_event(&mut history, CrashSource::Panic, 5, None);
        apply_crash_event(&mut history, CrashSource::FrontendFatal, 30, None);
        apply_crash_event(&mut history, CrashSource::AbnormalExit, 59, None);
        assert_eq!(history.consecutive_startup_crashes, 3);
        assert!(history.safe_mode_latched);
    }

    #[test]
    fn window_boundary_is_inclusive_at_60_exclusive_after() {
        let mut history = CrashHistory::default();
        apply_crash_event(&mut history, CrashSource::Panic, STARTUP_CRASH_WINDOW_SECS, None);
        assert_eq!(history.consecutive_startup_crashes, 1);
        apply_crash_event(
            &mut history,
            CrashSource::Panic,
            STARTUP_CRASH_WINDOW_SECS + 1,
            None,
        );
        assert_eq!(
            history.consecutive_startup_crashes, 0,
            "a crash after the window breaks the streak"
        );
    }

    #[test]
    fn non_startup_crash_breaks_streak_but_keeps_latch() {
        let mut history = CrashHistory::default();
        for _ in 0..SAFE_MODE_THRESHOLD {
            apply_crash_event(&mut history, CrashSource::Panic, 1, None);
        }
        assert!(history.safe_mode_latched);
        apply_crash_event(&mut history, CrashSource::Panic, ELAPSED_UNKNOWN, None);
        assert_eq!(history.consecutive_startup_crashes, 0);
        assert!(history.safe_mode_latched, "latch survives streak break");
    }

    #[test]
    fn history_is_trimmed_to_keep_limit() {
        let mut history = CrashHistory::default();
        for _ in 0..(CRASH_HISTORY_KEEP + 10) {
            apply_crash_event(&mut history, CrashSource::Panic, ELAPSED_UNKNOWN, None);
        }
        assert_eq!(history.events.len(), CRASH_HISTORY_KEEP);
    }

    #[test]
    fn seconds_since_session_start_finds_own_marker_by_pid() {
        let dir = tempdir().unwrap();
        let start = 1_000_000;
        let marker = marker_with(std::process::id(), start);
        write_json_atomic(&dir.path().join("m.json"), &marker).unwrap();

        let elapsed = seconds_since_session_start_in_dir(dir.path(), std::process::id(), start + 42);
        assert_eq!(elapsed, 42);
    }

    #[test]
    fn seconds_since_session_start_unknown_without_marker() {
        let dir = tempdir().unwrap();
        assert_eq!(
            seconds_since_session_start_in_dir(dir.path(), std::process::id(), now_epoch_secs()),
            ELAPSED_UNKNOWN
        );
    }

    #[test]
    fn seconds_since_session_start_rejects_clock_skew() {
        let dir = tempdir().unwrap();
        let marker = marker_with(std::process::id(), 0);
        write_json_atomic(&dir.path().join("m.json"), &marker).unwrap();

        // ~52 years of "elapsed" time → implausible, treated as unknown.
        let elapsed =
            seconds_since_session_start_in_dir(dir.path(), std::process::id(), now_epoch_secs());
        assert_eq!(elapsed, ELAPSED_UNKNOWN);
    }

    #[test]
    fn crash_history_roundtrip_and_reset() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("crash-history.json");

        let mut history = CrashHistory::default();
        for _ in 0..SAFE_MODE_THRESHOLD {
            apply_crash_event(&mut history, CrashSource::Panic, 1, Some("s1".into()));
        }
        write_history_to(&path, &history);

        let loaded = read_history_from(&path);
        assert!(loaded.safe_mode_latched);
        assert_eq!(loaded.consecutive_startup_crashes, SAFE_MODE_THRESHOLD);
        assert_eq!(loaded.events.len(), SAFE_MODE_THRESHOLD);

        let mut cleared = loaded;
        cleared.consecutive_startup_crashes = 0;
        cleared.safe_mode_latched = false;
        write_history_to(&path, &cleared);
        let reloaded = read_history_from(&path);
        assert!(!reloaded.safe_mode_latched);
        assert_eq!(reloaded.consecutive_startup_crashes, 0);
    }

    #[test]
    fn read_history_tolerates_missing_or_corrupt_file() {
        let dir = tempdir().unwrap();
        let missing = read_history_from(&dir.path().join("absent.json"));
        assert!(!missing.safe_mode_latched);

        let corrupt_path = dir.path().join("corrupt.json");
        fs::write(&corrupt_path, "{{{{").unwrap();
        let corrupt = read_history_from(&corrupt_path);
        assert!(!corrupt.safe_mode_latched);
        assert!(corrupt.events.is_empty());
    }

    #[test]
    fn crash_source_strings_match_pending_crash_pipeline() {
        assert_eq!(CrashSource::Panic.as_str(), "rust-panic-hook");
        assert_eq!(CrashSource::FrontendFatal.as_str(), "frontend-runtime");
        assert_eq!(CrashSource::AbnormalExit.as_str(), "abnormal-exit");
    }
}
