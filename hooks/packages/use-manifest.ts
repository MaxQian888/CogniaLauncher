'use client';

import { useCallback, useState } from 'react';
import * as tauri from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { toast } from 'sonner';
import type {
  LockfileDocument,
  ManifestApplyOptions,
  ManifestApplyReport,
  ManifestCheckReport,
  ManifestCleanupOptions,
  ManifestCleanupReport,
  ManifestDocument,
  ManifestDumpOptions,
  ManifestPaths,
  ManifestScope,
  ManifestTrustStatusReport,
} from '@/types/manifest';

/**
 * Declarative manifest workspace state: scope selection, resolved paths and
 * the dump / check / apply / cleanup / update lifecycle.
 */
export function useManifest(initialScope?: ManifestScope) {
  const [scope, setScope] = useState<ManifestScope>(
    initialScope ?? { kind: 'global' },
  );
  const [paths, setPaths] = useState<ManifestPaths | null>(null);
  const [checkReport, setCheckReport] = useState<ManifestCheckReport | null>(null);
  const [lockfile, setLockfile] = useState<LockfileDocument | null>(null);
  const [profiles, setProfiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const refreshProfiles = useCallback(
    async (target?: ManifestScope): Promise<string[]> => {
      try {
        const names = await tauri.manifestListProfiles(target ?? scope);
        setProfiles(names);
        return names;
      } catch {
        // Profile listing is best-effort decoration; never toast.
        setProfiles([]);
        return [];
      }
    },
    [scope],
  );

  const refreshPaths = useCallback(
    async (target?: ManifestScope): Promise<ManifestPaths | null> => {
      try {
        const resolved = await tauri.manifestPaths(target ?? scope);
        setPaths(resolved);
        void refreshProfiles(target);
        return resolved;
      } catch (error) {
        toast.error(formatError(error));
        return null;
      }
    },
    [scope, refreshProfiles],
  );

  const changeScope = useCallback(
    async (next: ManifestScope) => {
      setScope(next);
      setCheckReport(null);
      setLockfile(null);
      setProfiles([]);
      await refreshPaths(next);
    },
    [refreshPaths],
  );

  const dump = useCallback(
    async (options?: ManifestDumpOptions): Promise<ManifestDocument | null> => {
      setBusy(true);
      try {
        const manifest = await tauri.manifestDump(scope, options);
        await refreshPaths();
        return manifest;
      } catch (error) {
        toast.error(formatError(error));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [scope, refreshPaths],
  );

  const check = useCallback(
    async (profile?: string): Promise<ManifestCheckReport | null> => {
      setBusy(true);
      try {
        const report = await tauri.manifestCheck(scope, profile);
        setCheckReport(report);
        return report;
      } catch (error) {
        toast.error(formatError(error));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [scope],
  );

  const apply = useCallback(
    async (options?: ManifestApplyOptions): Promise<ManifestApplyReport | null> => {
      setBusy(true);
      try {
        const report = await tauri.manifestApply(scope, options);
        return report;
      } catch (error) {
        toast.error(formatError(error));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [scope],
  );

  const cleanup = useCallback(
    async (
      options?: ManifestCleanupOptions,
    ): Promise<ManifestCleanupReport | null> => {
      setBusy(true);
      try {
        return await tauri.manifestCleanup(scope, options);
      } catch (error) {
        toast.error(formatError(error));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [scope],
  );

  const update = useCallback(
    async (bump?: boolean, packages?: string[]): Promise<ManifestApplyReport | null> => {
      setBusy(true);
      try {
        return await tauri.manifestUpdate(scope, bump, packages);
      } catch (error) {
        toast.error(formatError(error));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [scope],
  );

  const readLock = useCallback(async (): Promise<LockfileDocument | null> => {
    try {
      const lock = await tauri.manifestLockRead(scope);
      setLockfile(lock);
      return lock;
    } catch (error) {
      toast.error(formatError(error));
      return null;
    }
  }, [scope]);

  const trustStatus = useCallback(async (): Promise<ManifestTrustStatusReport | null> => {
    try {
      return await tauri.manifestTrustStatus(scope);
    } catch (error) {
      toast.error(formatError(error));
      return null;
    }
  }, [scope]);

  /** Grant trust for the hooks content identified by `hooksHash`. */
  const grantTrust = useCallback(
    async (hooksHash: string): Promise<boolean> => {
      try {
        await tauri.manifestTrustGrant(scope, hooksHash);
        return true;
      } catch (error) {
        toast.error(formatError(error));
        return false;
      }
    },
    [scope],
  );

  const revokeTrust = useCallback(async (): Promise<boolean> => {
    try {
      return await tauri.manifestTrustRevoke(scope);
    } catch (error) {
      toast.error(formatError(error));
      return false;
    }
  }, [scope]);

  return {
    scope,
    paths,
    checkReport,
    lockfile,
    profiles,
    busy,
    changeScope,
    refreshPaths,
    refreshProfiles,
    dump,
    check,
    apply,
    cleanup,
    update,
    readLock,
    trustStatus,
    grantTrust,
    revokeTrust,
  };
}
