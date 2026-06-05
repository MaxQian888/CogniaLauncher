'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { WslDistroResources } from '@/types/tauri';

export type WslDistroResourcesStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'unavailable';

export interface UseWslDistroResourcesPollingOptions {
  distroName: string;
  isRunning: boolean;
  getDistroResources: ((distro: string) => Promise<WslDistroResources | null>) | undefined;
  /** When the consumer already owns a snapshot pipeline (e.g. detail page info bundle), suppress self-polling. */
  hasSnapshotInfo?: boolean;
  /** Enables interval-based refresh while the document is visible. */
  autoRefresh?: boolean;
  /** Sampling interval in ms (default 5000). */
  intervalMs?: number;
  /** Number of historical samples retained (default 12 ≈ 1 minute at 5s cadence). */
  historyPoints?: number;
}

export interface UseWslDistroResourcesPollingResult {
  current: WslDistroResources | null;
  history: WslDistroResources[];
  status: WslDistroResourcesStatus;
  lastUpdatedAt: string | null;
  refresh: () => void;
}

const DEFAULT_INTERVAL_MS = 5000;
const DEFAULT_HISTORY_POINTS = 12;

/**
 * Polls `wsl_get_distro_resources` for a single running distro and keeps a bounded history
 * window for sparkline visualizations. Extracted from `components/wsl/wsl-distro-overview.tsx`
 * (lines 137-192 of the pre-refactor file) so the same data path is shared by the detail
 * Overview tab and the list/grid mini-charts.
 *
 * Pauses sampling when the document is hidden or the distro is not running.
 */
export function useWslDistroResourcesPolling({
  distroName,
  isRunning,
  getDistroResources,
  hasSnapshotInfo = false,
  autoRefresh = false,
  intervalMs = DEFAULT_INTERVAL_MS,
  historyPoints = DEFAULT_HISTORY_POINTS,
}: UseWslDistroResourcesPollingOptions): UseWslDistroResourcesPollingResult {
  const [current, setCurrent] = useState<WslDistroResources | null>(null);
  const [history, setHistory] = useState<WslDistroResources[]>([]);
  const [status, setStatus] = useState<WslDistroResourcesStatus>('idle');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const cancelledRef = useRef(false);
  const historyLimitRef = useRef(historyPoints);

  // Latest-ref pattern: keep the limit readable from stable callbacks without
  // mutating the ref during render.
  useEffect(() => {
    historyLimitRef.current = historyPoints;
  }, [historyPoints]);

  // Reset accumulated state when the target distro changes.
  // Adjust-during-render (guarded by the previous value) instead of a
  // synchronous setState inside an effect.
  const [lastDistro, setLastDistro] = useState(distroName);
  if (lastDistro !== distroName) {
    setLastDistro(distroName);
    setHistory([]);
    setCurrent(null);
    setLastUpdatedAt(null);
    setStatus('idle');
  }

  // Clear stale samples when the distro stops (same render-phase pattern).
  const [wasRunning, setWasRunning] = useState(isRunning);
  if (wasRunning !== isRunning) {
    setWasRunning(isRunning);
    if (!isRunning) {
      setHistory([]);
      setCurrent(null);
      setLastUpdatedAt(null);
      setStatus('idle');
    }
  }

  // Static availability/idleness is derived at render rather than synced into
  // state via effects; `status` state only tracks the async sampling flow.
  const derivedStatus: WslDistroResourcesStatus = !getDistroResources
    ? 'unavailable'
    : !hasSnapshotInfo && !isRunning
      ? 'idle'
      : status;

  const applySample = useCallback((sample: WslDistroResources | null) => {
    setCurrent(sample);
    if (sample) {
      setHistory((prev) => {
        const next = [...prev, sample];
        return next.length > historyLimitRef.current
          ? next.slice(next.length - historyLimitRef.current)
          : next;
      });
      setLastUpdatedAt(new Date().toLocaleTimeString());
      setStatus('success');
    } else {
      setStatus('unavailable');
    }
  }, []);

  const sample = useCallback(
    () =>
      // Every state transition runs inside a promise callback, never
      // synchronously in a calling effect's body.
      Promise.resolve().then(async () => {
        if (cancelledRef.current) return;
        if (!getDistroResources) {
          setStatus('unavailable');
          return;
        }
        setStatus((prev) => (prev === 'success' ? prev : 'loading'));
        try {
          const result = await getDistroResources(distroName);
          if (!cancelledRef.current) {
            applySample(result);
          }
        } catch {
          if (!cancelledRef.current) {
            setStatus('unavailable');
          }
        }
      }),
    [applySample, distroName, getDistroResources],
  );

  const refresh = useCallback(() => {
    cancelledRef.current = false;
    setStatus('loading');
    void sample();
  }, [sample]);

  // Initial fetch when running.
  useEffect(() => {
    if (hasSnapshotInfo || !isRunning || !getDistroResources) return;
    cancelledRef.current = false;
    void sample();
    return () => {
      cancelledRef.current = true;
    };
  }, [distroName, getDistroResources, hasSnapshotInfo, isRunning, sample]);

  // Interval polling guarded by visibility + running state.
  useEffect(() => {
    if (hasSnapshotInfo) return;
    if (!autoRefresh || !isRunning || !getDistroResources) return;
    if (typeof window === 'undefined') return;

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (intervalId) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      intervalId = setInterval(() => {
        void sample();
      }, intervalMs);
    };

    const stop = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.visibilityState === 'visible') {
        start();
      } else {
        stop();
      }
    };

    start();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      stop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [autoRefresh, getDistroResources, hasSnapshotInfo, intervalMs, isRunning, sample]);

  return { current, history, status: derivedStatus, lastUpdatedAt, refresh };
}
