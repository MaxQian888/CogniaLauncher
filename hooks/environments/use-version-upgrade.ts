'use client';

import { useCallback, useState } from 'react';
import type { OutdatedReport, PinDiff, PinWriteRequest } from '@/lib/tauri';
import * as tauri from '@/lib/tauri';
import type { UpgradeContext, UpgradeMode, UpgradePhase } from '@/types/environments';

export type { UpgradeContext };

interface UseVersionUpgradeOptions {
  /** Global pin driver (from useEnvironments — keeps the store in sync). */
  setGlobalVersion: (
    envType: string,
    version: string,
    providerId?: string,
  ) => Promise<unknown>;
  /** Called after the whole upgrade flow finishes (refresh data). */
  onCompleted?: () => void | Promise<void>;
}

function upgradeTargetFor(
  report: OutdatedReport,
  mode: UpgradeMode,
): string | null {
  return mode === 'upgrade' ? report.newestMatching : report.absoluteLatest;
}

/** Build the write-back request for a report's pin source file. */
function buildPinRequest(
  report: OutdatedReport,
  newVersion: string,
): PinWriteRequest | null {
  if (!report.pinSource || !report.pinSourcePath) return null;
  const sourcePath = report.pinSourcePath;
  const separatorIndex = Math.max(
    sourcePath.lastIndexOf('\\'),
    sourcePath.lastIndexOf('/'),
  );
  const projectDir =
    separatorIndex > 0 ? sourcePath.slice(0, separatorIndex) : sourcePath;
  return {
    envType: report.envType,
    source: report.pinSource,
    projectDir,
    filePath: sourcePath,
    newVersion,
  };
}

/**
 * Interactive upgrade orchestration (mise `upgrade` / `--bump` semantics):
 * install the target -> update the pin (file write-back or global switch) ->
 * offer package migration -> offer cleanup of the old version.
 *
 * Dialogs stay owned by the page; this hook only sequences open/close flags.
 */
export function useVersionUpgrade({
  setGlobalVersion,
  onCompleted,
}: UseVersionUpgradeOptions) {
  const [phase, setPhase] = useState<UpgradePhase>('idle');
  const [current, setCurrent] = useState<UpgradeContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastDiff, setLastDiff] = useState<PinDiff | null>(null);

  // Diff preview dialog state
  const [diffOpen, setDiffOpen] = useState(false);
  const [pendingDiff, setPendingDiff] = useState<PinDiff | null>(null);

  // Follow-up dialog flags (page renders MigratePackagesDialog/CleanupDialog)
  const [migrateOpen, setMigrateOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);

  const finish = useCallback(async () => {
    setPhase('done');
    setCurrent(null);
    await onCompleted?.();
    setPhase('idle');
  }, [onCompleted]);

  /** Step 4: cleanup dialog closed (applied or skipped). */
  const completeCleanup = useCallback(async () => {
    setCleanupOpen(false);
    await finish();
  }, [finish]);

  /** Step 3: migrate dialog closed (applied or skipped) -> offer cleanup. */
  const completeMigrate = useCallback((migrated: boolean) => {
    setMigrateOpen(false);
    if (migrated) {
      setPhase('cleanupPrompt');
      setCleanupOpen(true);
    } else {
      void finish();
    }
  }, [finish]);

  /** Run the full upgrade for one outdated report. */
  const startUpgrade = useCallback(
    async (report: OutdatedReport, mode: UpgradeMode) => {
      const toVersion = upgradeTargetFor(report, mode);
      if (!toVersion || !tauri.isTauri()) return;
      setCurrent({ report, mode, toVersion });
      setError(null);
      setLastDiff(null);

      try {
        // 1+2. Install + pin update run as ONE backend orchestration
        //    (env_upgrade): resolve target, install when missing, then either
        //    switch the global version or write the file pin back format-
        //    preserving. Migration/cleanup stay interactive dialogs here, so
        //    the backend flags are off.
        setPhase('installing');
        const result = await tauri.envUpgrade(
          report.envType,
          report.pinSourcePath ?? '.',
          mode === 'upgrade' ? { kind: 'matching' } : { kind: 'bump' },
          {
            providerId: report.providerId,
            writeBack: true,
            migratePackages: false,
            cleanupOld: false,
          },
        );
        setPhase('pinning');
        setLastDiff(result.pinDiff ?? null);
        // Keep the environments store in sync when the backend switched the
        // global version (no store event flows from a backend-only switch).
        if (result.globalSwitched) {
          await setGlobalVersion(report.envType, toVersion, report.providerId);
        }

        // 3. Offer package migration when an old version remains.
        if (report.currentResolved && report.currentResolved !== toVersion) {
          setPhase('migratePrompt');
          setMigrateOpen(true);
        } else {
          await finish();
        }
      } catch (err) {
        setPhase('error');
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [setGlobalVersion, finish],
  );

  /** Open the diff preview for the pin write a report would perform. */
  const previewPin = useCallback(
    async (report: OutdatedReport, mode: UpgradeMode) => {
      const toVersion = upgradeTargetFor(report, mode);
      if (!toVersion || !tauri.isTauri()) return;
      const request = buildPinRequest(report, toVersion);
      if (!request) return;
      try {
        setCurrent({ report, mode, toVersion });
        setPendingDiff(await tauri.envPinPreview(request));
        setDiffOpen(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [],
  );

  /** Confirm the previewed diff: run the full upgrade for its context. */
  const confirmPreview = useCallback(async () => {
    setDiffOpen(false);
    setPendingDiff(null);
    if (current) {
      await startUpgrade(current.report, current.mode);
    }
  }, [current, startUpgrade]);

  const closePreview = useCallback((open: boolean) => {
    setDiffOpen(open);
    if (!open) setPendingDiff(null);
  }, []);

  const busy =
    phase === 'installing' || phase === 'pinning' || phase === 'resolving';

  return {
    phase,
    busy,
    error,
    current,
    lastDiff,
    startUpgrade,
    previewPin,
    // Diff preview dialog
    diffOpen,
    pendingDiff,
    confirmPreview,
    closePreview,
    // Follow-up dialogs (page-owned)
    migrateOpen,
    completeMigrate,
    cleanupOpen,
    completeCleanup,
  };
}
