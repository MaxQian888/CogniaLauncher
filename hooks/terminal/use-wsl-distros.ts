'use client';

import { useCallback, useEffect, useState } from 'react';
import * as tauri from '@/lib/tauri';
import { isTauri } from '@/lib/platform';
import type { WslDistroStatus } from '@/types/tauri';

interface UseWslDistrosOptions {
  /** When false, the hook will not auto-fetch on mount. Defaults to true. */
  enabled?: boolean;
}

export interface UseWslDistrosReturn {
  distros: WslDistroStatus[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/**
 * Lazy hook fetching the list of installed WSL distributions on demand.
 * Intentionally isolated from the giant use-terminal hook so the Profile form
 * can pull this data only when shell type is `wsl`.
 */
export function useWslDistros({ enabled = true }: UseWslDistrosOptions = {}): UseWslDistrosReturn {
  const [distros, setDistros] = useState<WslDistroStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isTauri()) {
      setDistros([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await tauri.wslListDistros();
      setDistros(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, refresh]);

  return { distros, loading, error, refresh };
}
