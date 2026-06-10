'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import * as tauri from '@/lib/tauri';
import { isTauri } from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { useProjectStore } from '@/lib/stores/project';
import type { ManifestApplyReport } from '@/types/manifest';

/**
 * Project profile management: lists `[profiles.*]` from the project's manifest,
 * reads the active profile off the tracked project, and switches profiles
 * (persist active + re-apply via the backend).
 */
export function useProjectProfiles(projectPath: string | null) {
  const [profiles, setProfiles] = useState<string[]>([]);
  const [switching, setSwitching] = useState(false);

  const upsertProject = useProjectStore((s) => s.upsertProject);
  const activeProfile = useProjectStore((s) => {
    if (!projectPath) return null;
    return (
      s.trackedProjects.find((p) => p.path === projectPath)?.activeProfile ??
      null
    );
  });

  const refreshProfiles = useCallback(async (): Promise<string[]> => {
    if (!projectPath || !isTauri()) {
      setProfiles([]);
      return [];
    }
    try {
      const names = await tauri.manifestListProfiles({
        kind: 'project',
        dir: projectPath,
      });
      setProfiles(names);
      return names;
    } catch {
      // Profile listing is best-effort decoration; never toast.
      setProfiles([]);
      return [];
    }
  }, [projectPath]);

  useEffect(() => {
    void refreshProfiles();
  }, [refreshProfiles]);

  const switchProfile = useCallback(
    async (name: string | null): Promise<ManifestApplyReport | null> => {
      if (!projectPath || !isTauri()) return null;
      setSwitching(true);
      try {
        const updated = await tauri.projectSetActiveProfile(projectPath, name);
        upsertProject(updated);
        return await tauri.projectApplyProfile(projectPath);
      } catch (err) {
        toast.error(formatError(err));
        return null;
      } finally {
        setSwitching(false);
      }
    },
    [projectPath, upsertProject],
  );

  return {
    profiles,
    activeProfile,
    switching,
    refreshProfiles,
    switchProfile,
  };
}
