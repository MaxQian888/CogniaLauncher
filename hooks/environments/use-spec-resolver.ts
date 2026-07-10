'use client';

import { useEffect, useRef, useState } from 'react';
import type { ResolvedVersion } from '@/lib/tauri';
import * as tauri from '@/lib/tauri';

const RESOLVE_DEBOUNCE_MS = 300;

export interface SpecResolverState {
  /** Live resolution of the current spec (null until resolved / when stale). */
  resolved: ResolvedVersion | null;
  /** A resolve request is in flight or pending debounce. */
  resolving: boolean;
}

interface ResolutionEntry {
  /** envType:spec:providerId the entry was resolved for. */
  key: string;
  resolved: ResolvedVersion | null;
}

function entryKey(
  envType: string,
  spec: string,
  providerId?: string,
  projectPath?: string,
): string {
  return `${envType}::${spec}::${providerId ?? ''}::${projectPath ?? ''}`;
}

/**
 * Debounced live resolution of a version spec ("20", "lts", "^18") against
 * the provider's available versions via `env_resolve_version`.
 *
 * State is keyed by (envType, spec, providerId): stale responses are dropped
 * by key comparison, and `resolved`/`resolving` are derived — never set
 * synchronously inside the effect.
 */
export function useSpecResolver(
  envType: string,
  spec: string,
  providerId?: string,
  projectPath?: string,
): SpecResolverState {
  const [entry, setEntry] = useState<ResolutionEntry | null>(null);
  const requestIdRef = useRef(0);

  const trimmed = spec.trim();
  const active = trimmed.length > 0 && tauri.isTauri();
  const key = entryKey(envType, trimmed, providerId, projectPath);

  useEffect(() => {
    if (!active) return;

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    const timer = setTimeout(() => {
      // Pass the project dir so project-scoped `[alias]` entries resolve.
      tauri
        .envResolveVersion(envType, trimmed, providerId, undefined, projectPath)
        .then((result) => {
          if (requestIdRef.current !== requestId) return;
          setEntry({ key, resolved: result });
        })
        .catch(() => {
          if (requestIdRef.current !== requestId) return;
          setEntry({ key, resolved: null });
        });
    }, RESOLVE_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [active, envType, trimmed, providerId, projectPath, key]);

  const isCurrent = active && entry?.key === key;
  return {
    resolved: isCurrent ? entry.resolved : null,
    resolving: active && !isCurrent,
  };
}
