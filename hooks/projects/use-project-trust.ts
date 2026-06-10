'use client';

import { useCallback } from 'react';
import { toast } from 'sonner';
import * as tauri from '@/lib/tauri';
import { isTauri } from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { useProjectStore } from '@/lib/stores/project';
import type { ProjectTrustInfo } from '@/types/projects';

/**
 * Project trust management (direnv / mise model): a project's cognia.toml that
 * declares hooks or an `[env]` block must be explicitly trusted before the
 * shell hook will auto-activate it. Trust is keyed by a content fingerprint, so
 * editing the security surface re-prompts. Mirrors the backend `project_trust*`
 * commands into the ephemeral `trustByPath` store slice.
 */
export function useProjectTrust() {
  const trustByPath = useProjectStore((s) => s.trustByPath);
  const setTrust = useProjectStore((s) => s.setTrust);

  /** Re-evaluate trust for a project and cache the result. */
  const refreshTrust = useCallback(
    async (path: string): Promise<ProjectTrustInfo | null> => {
      if (!isTauri()) return null;
      try {
        const info = await tauri.projectTrustStatus(path);
        setTrust(path, info);
        return info;
      } catch (err) {
        toast.error(formatError(err));
        return null;
      }
    },
    [setTrust],
  );

  /** Grant trust at the manifest's current security hash. */
  const trust = useCallback(
    async (path: string): Promise<ProjectTrustInfo | null> => {
      if (!isTauri()) return null;
      try {
        const info = await tauri.projectTrust(path);
        setTrust(path, info);
        return info;
      } catch (err) {
        toast.error(formatError(err));
        return null;
      }
    },
    [setTrust],
  );

  /** Revoke trust; the next activation will re-prompt. */
  const revokeTrust = useCallback(
    async (path: string): Promise<boolean> => {
      if (!isTauri()) return false;
      try {
        const removed = await tauri.projectRevokeTrust(path);
        await refreshTrust(path);
        return removed;
      } catch (err) {
        toast.error(formatError(err));
        return false;
      }
    },
    [refreshTrust],
  );

  return {
    trustByPath,
    refreshTrust,
    trust,
    revokeTrust,
  };
}
