//! Task-runner data shapes (IPC-serializable where surfaced to the GUI/CLI).

use crate::config::manifest::TaskConfig;
use serde::Serialize;
use std::path::PathBuf;

/// A resolved, runnable task: its config plus the DEFINING layer context
/// (trust key + the directory `dir`/`sources`/`outputs` resolve against).
#[derive(Debug, Clone)]
pub struct EffectiveTask {
    pub name: String,
    pub config: TaskConfig,
    /// The defining manifest layer file (trust registry key). For file tasks,
    /// the manifest layer of the directory whose task dir defined it.
    pub layer_path: PathBuf,
    /// The defining layer's directory (default cwd / path base).
    pub layer_dir: PathBuf,
    /// Defined by an executable in `cognia-tasks/` / `.cognia/tasks/` rather
    /// than the `[tasks]` table.
    pub file_task: bool,
}

/// Listing entry for `cognia tasks` / the GUI Tasks panel.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskListEntry {
    pub name: String,
    pub description: Option<String>,
    pub aliases: Vec<String>,
    pub run: Vec<String>,
    pub depends: Vec<String>,
    pub depends_post: Vec<String>,
    pub wait_for: Vec<String>,
    pub sources: Vec<String>,
    pub outputs: Vec<String>,
    pub hide: bool,
    pub file_task: bool,
    /// Defining layer file (shown as provenance in the GUI).
    pub layer_path: String,
    /// Freshness verdict when the task declares sources+outputs
    /// (`None` = not applicable / not computed).
    pub up_to_date: Option<bool>,
}

/// Why a task did not execute its commands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TaskSkipReason {
    /// `sources`/`outputs` freshness said up-to-date.
    UpToDate,
    /// Platform filter excluded it on this host.
    Platform,
    /// An upstream dependency failed, so this task never started.
    DependencyFailed,
}

/// Terminal state of one task in a run.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case", tag = "kind")]
pub enum TaskStatus {
    Succeeded,
    Failed { exit_code: Option<i32>, message: String },
    Skipped { reason: TaskSkipReason },
}

/// Per-task outcome in a run report.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskOutcome {
    pub name: String,
    pub status: TaskStatus,
    pub duration_ms: u64,
}

/// Result of a whole `run_tasks` invocation.
#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TaskRunReport {
    pub outcomes: Vec<TaskOutcome>,
    /// True when any task failed (dependents were skipped).
    pub failed: bool,
    /// Set when a defining layer is untrusted — nothing ran; the prompt
    /// carries the surface to review.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trust_required: Option<crate::core::shell_hook::ProjectTrustPrompt>,
    /// Non-fatal notices (env template failures, missing venv, …).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub warnings: Vec<String>,
}

/// Live progress event, streamed to the CLI printer / GUI Tauri events.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case", tag = "kind")]
pub enum TaskEvent {
    TaskStarted {
        name: String,
        commands: Vec<String>,
    },
    /// One captured output line (already redaction-masked).
    OutputLine {
        name: String,
        stream: String,
        line: String,
    },
    TaskFinished {
        name: String,
        status: TaskStatus,
        duration_ms: u64,
    },
}

/// Options for a task run.
#[derive(Debug, Clone, Default)]
pub struct TaskRunOptions {
    /// Extra arguments appended to the LAST run command of each requested
    /// task (mise `--` passthrough).
    pub args: Vec<String>,
    /// Max concurrently running tasks (independent DAG branches). 0 → 4.
    pub jobs: usize,
    /// Run even when sources/outputs say up-to-date.
    pub force: bool,
}
