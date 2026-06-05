'use client';

import { useEffect, useState } from 'react';
import type { WritablePinSource } from '@/lib/tauri';
import * as tauri from '@/lib/tauri';

/**
 * Writable pin sources (detection files that support format-preserving
 * write-back) for an environment in a project directory.
 *
 * Results accumulate in a keyed map so revisiting a previously fetched
 * envType+projectPath is served without another backend call, and the
 * current value is derived — never set synchronously inside the effect.
 */
export function useWritablePinSources(envType: string, projectPath: string) {
  const [fetched, setFetched] = useState<Record<string, WritablePinSource[]>>({});

  const trimmedPath = projectPath.trim();
  const active = envType.length > 0 && trimmedPath.length > 0 && tauri.isTauri();
  const cacheKey = `${envType}:${trimmedPath}`;

  useEffect(() => {
    if (!active || cacheKey in fetched) return;

    let cancelled = false;
    tauri
      .envWritablePinSources(envType, trimmedPath)
      .then((result) => {
        if (cancelled) return;
        setFetched((previous) =>
          cacheKey in previous ? previous : { ...previous, [cacheKey]: result },
        );
      })
      .catch(() => {
        if (cancelled) return;
        setFetched((previous) =>
          cacheKey in previous ? previous : { ...previous, [cacheKey]: [] },
        );
      });

    return () => {
      cancelled = true;
    };
  }, [active, envType, trimmedPath, cacheKey, fetched]);

  const sources = active ? fetched[cacheKey] ?? [] : [];
  const loading = active && !(cacheKey in fetched);
  const recommended = sources.find((s) => s.recommended) ?? null;

  return { sources, recommended, loading };
}
