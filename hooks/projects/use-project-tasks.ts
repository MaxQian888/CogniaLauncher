'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as tauri from '@/lib/tauri';
import type {
  TaskListEntry,
  TaskRunProgressEvent,
  TaskRunReport,
} from '@/types/tasks';

export interface TaskOutputLine {
  task: string;
  stream: 'stdout' | 'stderr';
  line: string;
}

/**
 * Project Tasks panel driver: list the effective tasks for a directory, run
 * one (streaming `task-run-progress` events into an output buffer), cancel a
 * run, and refresh freshness after completion.
 */
export function useProjectTasks(projectPath: string | null) {
  const [tasks, setTasks] = useState<TaskListEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [output, setOutput] = useState<TaskOutputLine[]>([]);
  const [lastReport, setLastReport] = useState<TaskRunReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runIdRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (!projectPath || !tauri.isTauri()) return;
    setLoading(true);
    try {
      setTasks(await tauri.taskList(projectPath));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectPath]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Stream run progress into the output buffer.
  useEffect(() => {
    if (!tauri.isTauri()) return;
    let unlisten: (() => void) | undefined;
    void (async () => {
      const { listen } = await import('@tauri-apps/api/event');
      unlisten = await listen<TaskRunProgressEvent>(
        'task-run-progress',
        (event) => {
          const payload = event.payload;
          if (payload.runId !== runIdRef.current) return;
          if (payload.kind === 'output_line') {
            setOutput((prev) => [
              ...prev.slice(-999),
              { task: payload.name, stream: payload.stream, line: payload.line },
            ]);
          }
        },
      );
    })();
    return () => unlisten?.();
  }, []);

  const runTask = useCallback(
    async (name: string, options?: { force?: boolean }) => {
      if (!projectPath || !tauri.isTauri() || runIdRef.current) return null;
      const runId = `gui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      runIdRef.current = runId;
      setRunning(name);
      setOutput([]);
      setLastReport(null);
      setError(null);
      try {
        const report = await tauri.taskRun(projectPath, [name], runId, {
          force: options?.force,
        });
        setLastReport(report);
        return report;
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        return null;
      } finally {
        runIdRef.current = null;
        setRunning(null);
        void refresh();
      }
    },
    [projectPath, refresh],
  );

  const cancelRun = useCallback(async () => {
    if (!runIdRef.current || !tauri.isTauri()) return;
    await tauri.taskCancel(runIdRef.current);
  }, []);

  return {
    tasks,
    loading,
    running,
    output,
    lastReport,
    error,
    refresh,
    runTask,
    cancelRun,
  };
}
