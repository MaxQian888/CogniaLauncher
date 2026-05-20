'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { isTauri } from '@/lib/tauri';

export interface SystemStats {
  cpu_percent: number;
  memory_used: number;
  memory_total: number;
  net_rx_bytes_per_sec: number;
  net_tx_bytes_per_sec: number;
  is_network_connected: boolean;
  sampled_at_ms: number;
}

export interface SystemStatsResult {
  current: SystemStats | null;
  history: SystemStats[];
  isAvailable: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

interface UseSystemStatsOptions {
  sampleIntervalMs?: number;
  historyPoints?: number;
}

export function useSystemStats({
  sampleIntervalMs = 2000,
  historyPoints = 30,
}: UseSystemStatsOptions = {}): SystemStatsResult {
  const [history, setHistory] = useState<SystemStats[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isAvailable, setIsAvailable] = useState<boolean>(() => isTauri());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const sample = useCallback(async () => {
    if (!isTauri()) {
      setIsAvailable(false);
      return;
    }
    try {
      const stats = await invoke<SystemStats>('system_stats_get');
      setIsAvailable(true);
      setError(null);
      setHistory((prev) => {
        const next = [...prev, stats];
        if (next.length > historyPoints) next.splice(0, next.length - historyPoints);
        return next;
      });
    } catch (err) {
      setIsAvailable(false);
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [historyPoints]);

  useEffect(() => {
    if (!isTauri()) {
      return;
    }

    let cancelled = false;

    const tick = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      await sample();
    };

    void tick();
    intervalRef.current = setInterval(() => void tick(), sampleIntervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !intervalRef.current) {
        intervalRef.current = setInterval(() => void tick(), sampleIntervalMs);
        void tick();
      } else if (document.visibilityState === 'hidden' && intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [sample, sampleIntervalMs]);

  return {
    current: history.length > 0 ? history[history.length - 1] : null,
    history,
    isAvailable,
    error,
    refresh: sample,
  };
}
