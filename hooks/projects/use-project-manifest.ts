'use client';

import { useCallback, useEffect } from 'react';
import { toast } from 'sonner';
import * as tauri from '@/lib/tauri';
import { isTauri } from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { useManifest } from '@/hooks/packages/use-manifest';
import { useProjectStore } from '@/lib/stores/project';
import type {
  ManifestApplyReport,
  ManifestDocument,
} from '@/types/manifest';

/**
 * Project-scoped manifest composition over `useManifest({ kind: 'project' })`.
 * On project-path change it runs check() + refreshProfiles() and writes the
 * drift report / manifest document into the project store. Apply is
 * profile-aware (delegates to the backend `project_apply_profile`).
 */
export function useProjectManifest(projectPath: string | null) {
  const manifest = useManifest(
    projectPath ? { kind: 'project', dir: projectPath } : { kind: 'global' },
  );
  const { changeScope, check, refreshProfiles, dump } = manifest;

  const setDrift = useProjectStore((s) => s.setDrift);
  const setManifestDoc = useProjectStore((s) => s.setManifest);
  const drift = useProjectStore((s) =>
    projectPath ? (s.driftByPath[projectPath] ?? null) : null,
  );
  const manifestDoc = useProjectStore((s) =>
    projectPath ? (s.manifestByPath[projectPath] ?? null) : null,
  );

  // Re-scope + recompute drift/profiles/manifest whenever the project changes.
  useEffect(() => {
    if (!projectPath || !isTauri()) return;
    let active = true;
    void (async () => {
      await changeScope({ kind: 'project', dir: projectPath });
      const [report, doc] = await Promise.all([check(), dump()]);
      if (!active) return;
      if (report) setDrift(projectPath, report);
      if (doc) setManifestDoc(projectPath, doc);
      void refreshProfiles({ kind: 'project', dir: projectPath });
    })();
    return () => {
      active = false;
    };
  }, [projectPath, changeScope, check, dump, refreshProfiles, setDrift, setManifestDoc]);

  /** Profile-aware project-local apply (reuses backend profile resolution). */
  const apply = useCallback(async (): Promise<ManifestApplyReport | null> => {
    if (!projectPath || !isTauri()) return null;
    try {
      return await tauri.projectApplyProfile(projectPath);
    } catch (err) {
      toast.error(formatError(err));
      return null;
    }
  }, [projectPath]);

  /** Fold local `.tool-version` style pins into the project's cognia.toml. */
  const syncLocalPins = useCallback(async (): Promise<ManifestDocument | null> => {
    if (!projectPath || !isTauri()) return null;
    try {
      const doc = await tauri.manifestSyncLocalPins({
        kind: 'project',
        dir: projectPath,
      });
      setManifestDoc(projectPath, doc);
      // Pins may resolve drift — recompute the report.
      const report = await check();
      if (report) setDrift(projectPath, report);
      return doc;
    } catch (err) {
      toast.error(formatError(err));
      return null;
    }
  }, [projectPath, check, setDrift, setManifestDoc]);

  /** Replace the project's cognia.toml `[env]` block and refresh the doc. */
  const setEnv = useCallback(
    async (
      vars: Record<string, string>,
      unset: string[],
      files: string[],
      pathAdd: string[],
    ): Promise<ManifestDocument | null> => {
      if (!projectPath || !isTauri()) return null;
      try {
        await tauri.projectSetEnv(projectPath, vars, unset, files, pathAdd);
        const doc = await dump();
        if (doc) setManifestDoc(projectPath, doc);
        return doc;
      } catch (err) {
        toast.error(formatError(err));
        return null;
      }
    },
    [projectPath, dump, setManifestDoc],
  );

  return {
    ...manifest,
    drift,
    manifestDoc,
    apply,
    syncLocalPins,
    setEnv,
  };
}
