/**
 * Project task-runner types (mise `[tasks]` parity).
 *
 * Mirrors `src-tauri/src/core/task_runner/types.rs` (camelCase serde).
 */

/** Listing entry for the Tasks panel / `cognia tasks`. */
export interface TaskListEntry {
  name: string;
  description?: string | null;
  aliases: string[];
  run: string[];
  depends: string[];
  dependsPost: string[];
  waitFor: string[];
  sources: string[];
  outputs: string[];
  hide: boolean;
  /** Defined by an executable under `cognia-tasks/` rather than `[tasks]`. */
  fileTask: boolean;
  /** Defining manifest layer file (provenance). */
  layerPath: string;
  /** Freshness verdict when sources+outputs are declared. */
  upToDate?: boolean | null;
}

export type TaskSkipReason = 'up_to_date' | 'platform' | 'dependency_failed';

export type TaskStatus =
  | { kind: 'succeeded' }
  | { kind: 'failed'; exit_code?: number | null; message: string }
  | { kind: 'skipped'; reason: TaskSkipReason };

export interface TaskOutcome {
  name: string;
  status: TaskStatus;
  durationMs: number;
}

export interface TaskRunReport {
  outcomes: TaskOutcome[];
  failed: boolean;
  trustRequired?: import('./projects').ProjectTrustPrompt | null;
  warnings?: string[];
}

/** Streamed `task-run-progress` Tauri event payload. */
export type TaskRunProgressEvent = { runId: string } & (
  | { kind: 'task_started'; name: string; commands: string[] }
  | { kind: 'output_line'; name: string; stream: 'stdout' | 'stderr'; line: string }
  | { kind: 'task_finished'; name: string; status: TaskStatus; duration_ms: number }
);
