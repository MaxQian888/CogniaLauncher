//! Project task runner (mise `[tasks]` parity).
//!
//! Tasks come from two sources per manifest layer, merged across the
//! ancestor chain (nearest layer wins per name):
//!
//! - the `[tasks]` table in `cognia.toml` / `cognia.local.toml`
//! - executable file tasks under `cognia-tasks/` / `.cognia/tasks/`
//!
//! Capabilities: `depends` / `depends_post` / `wait_for` DAG scheduling with
//! bounded parallelism and cycle detection, `sources`/`outputs`
//! timestamp-based up-to-date skipping, per-task env (templated, tools-aware)
//! and working dir, platform filters, quiet/hide flags, streamed
//! redaction-masked output, and the same trust gate as hooks (tasks execute
//! arbitrary code; file-task directories additionally require an explicit
//! grant — see `file_tasks`).
//!
//! Tasks run inside the directory's FULL activation environment: runtime
//! bins on PATH, `[env]` vars, auto-venv and session pins — exactly what a
//! hooked shell in that directory would see.

mod behavior;
mod file_tasks;
mod types;

pub use behavior::{assemble_process_env, collect_tasks, freshness, list_tasks, run_tasks, TaskEventSink};
pub use file_tasks::TASK_DIRS;
pub use types::*;

#[cfg(test)]
mod tests;
