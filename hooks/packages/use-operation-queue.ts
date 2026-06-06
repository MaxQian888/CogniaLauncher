'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as tauri from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { toast } from 'sonner';
import { useOperationsStore } from '@/lib/stores/operations';
import { useLocale } from '@/components/providers/locale-provider';
import {
  isTerminalOperationStatus,
  type EnqueueRequest,
  type Operation,
  type OperationKind,
  type RetryMode,
} from '@/types/operations';

let queueBridgeStarted = false;
let queueBridgePromise: Promise<void> | null = null;

/** Operation ids that already produced a terminal toast (module-level so
 * multiple hook consumers dedupe against the same set). */
const toastedTerminalIds = new Set<string>();

async function ensureOperationQueueBridge(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!tauri.isTauri()) return;
  if (queueBridgeStarted) return;
  if (queueBridgePromise) return queueBridgePromise;

  queueBridgePromise = (async () => {
    try {
      const store = useOperationsStore.getState();
      await Promise.all([
        tauri.listenOperationQueueChanged((event) => {
          useOperationsStore.getState().setOperations(event.operations);
        }),
        tauri.listenOperationProgress((event) => {
          useOperationsStore.getState().updateOperationProgress(event);
        }),
      ]);
      // Initial snapshot after listeners are armed (no missed transitions).
      store.setOperations(await tauri.queueList());
      queueBridgeStarted = true;
    } catch (error) {
      console.error('Failed to start operation queue bridge:', error);
    } finally {
      queueBridgePromise = null;
    }
  })();

  return queueBridgePromise;
}

/** Test-only reset for the module-level bridge state. */
export function __resetOperationQueueBridgeForTests() {
  queueBridgeStarted = false;
  queueBridgePromise = null;
  toastedTerminalIds.clear();
}

/**
 * Global operation queue: snapshot + live progress, enqueue/cancel/retry/
 * reorder actions and terminal-state toasts.
 */
export function useOperationQueue() {
  const { t } = useLocale();
  const operations = useOperationsStore((s) => s.operations);
  const progressMap = useOperationsStore((s) => s.progressMap);
  const parallelism = useOperationsStore((s) => s.parallelism);
  const isPanelOpen = useOperationsStore((s) => s.isPanelOpen);
  const setPanelOpen = useOperationsStore((s) => s.setPanelOpen);
  const setParallelismState = useOperationsStore((s) => s.setParallelism);

  useEffect(() => {
    void ensureOperationQueueBridge();
  }, []);

  // Terminal-state toasts (deduped per operation id across consumers).
  const seenRef = useRef(toastedTerminalIds);
  useEffect(() => {
    for (const op of operations) {
      if (!isTerminalOperationStatus(op.status)) continue;
      if (seenRef.current.has(op.id)) continue;
      seenRef.current.add(op.id);
      if (op.status === 'succeeded') {
        toast.success(
          t('packages.operationCompletedToast', {
            name: op.package,
            kind: t(`packages.operationKind.${op.kind}`),
          }),
        );
      } else if (op.status === 'failed') {
        toast.error(
          t('packages.operationFailedToast', {
            name: op.package,
            error: op.error ?? '',
          }),
        );
      }
    }
  }, [operations, t]);

  const queued = useMemo(
    () => operations.filter((op) => op.status === 'in_queue'),
    [operations],
  );
  const running = useMemo(
    () => operations.filter((op) => op.status === 'running'),
    [operations],
  );
  const finished = useMemo(
    () => operations.filter((op) => isTerminalOperationStatus(op.status)),
    [operations],
  );
  const badgeCount = queued.length + running.length;

  const refresh = useCallback(async () => {
    try {
      useOperationsStore.getState().setOperations(await tauri.queueList());
    } catch (error) {
      console.error('Failed to refresh operation queue:', error);
    }
  }, []);

  const enqueue = useCallback(
    async (
      kind: OperationKind,
      specs: string[],
      options?: { global?: boolean; force?: boolean; openPanel?: boolean },
    ): Promise<Operation[]> => {
      const requests: EnqueueRequest[] = specs.map((spec) => ({
        spec,
        kind,
        global: options?.global,
        force: options?.force,
      }));
      try {
        const created = await tauri.queueEnqueue(requests);
        toast.success(
          t('packages.operationEnqueued', { count: created.length }),
        );
        if (options?.openPanel !== false) {
          setPanelOpen(true);
        }
        return created;
      } catch (error) {
        toast.error(formatError(error));
        return [];
      }
    },
    [setPanelOpen, t],
  );

  const enqueueInstall = useCallback(
    (specs: string[], options?: { global?: boolean; force?: boolean; openPanel?: boolean }) =>
      enqueue('install', specs, options),
    [enqueue],
  );
  const enqueueUninstall = useCallback(
    (specs: string[], options?: { force?: boolean; openPanel?: boolean }) =>
      enqueue('uninstall', specs, options),
    [enqueue],
  );
  const enqueueUpdate = useCallback(
    (specs: string[], options?: { openPanel?: boolean }) =>
      enqueue('update', specs, options),
    [enqueue],
  );

  const cancel = useCallback(async (id: string): Promise<boolean> => {
    try {
      return await tauri.queueCancel(id);
    } catch (error) {
      toast.error(formatError(error));
      return false;
    }
  }, []);

  const retry = useCallback(
    async (id: string, mode: RetryMode): Promise<boolean> => {
      try {
        // The operation re-enters the queue; allow a fresh terminal toast.
        toastedTerminalIds.delete(id);
        return await tauri.queueRetry(id, mode);
      } catch (error) {
        toast.error(formatError(error));
        return false;
      }
    },
    [],
  );

  const promote = useCallback(async (id: string): Promise<boolean> => {
    try {
      return await tauri.queuePromote(id);
    } catch (error) {
      toast.error(formatError(error));
      return false;
    }
  }, []);

  const demote = useCallback(async (id: string): Promise<boolean> => {
    try {
      return await tauri.queueDemote(id);
    } catch (error) {
      toast.error(formatError(error));
      return false;
    }
  }, []);

  const clearFinished = useCallback(async (): Promise<number> => {
    try {
      return await tauri.queueClearFinished();
    } catch (error) {
      toast.error(formatError(error));
      return 0;
    }
  }, []);

  const setParallelism = useCallback(
    async (value: number): Promise<boolean> => {
      try {
        await tauri.queueSetMaxParallel(value);
        setParallelismState(value);
        return true;
      } catch (error) {
        toast.error(formatError(error));
        return false;
      }
    },
    [setParallelismState],
  );

  return {
    operations,
    queued,
    running,
    finished,
    progressMap,
    badgeCount,
    parallelism,
    isPanelOpen,
    setPanelOpen,
    refresh,
    enqueueInstall,
    enqueueUninstall,
    enqueueUpdate,
    cancel,
    retry,
    promote,
    demote,
    clearFinished,
    setParallelism,
  };
}
