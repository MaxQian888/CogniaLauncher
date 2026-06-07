'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePackageStore } from '@/lib/stores/packages';
import * as tauri from '@/lib/tauri';
import type { UpdateCheckSummary } from '@/types/tauri';
import type {
  CheckPackageUpdatesOptions,
  UseUpdateCheckReturn,
} from '@/types/packages';

const EMPTY_SUMMARY: UpdateCheckSummary = {
  updates: [],
  total_checked: 0,
  total_providers: 0,
  errors: [],
  provider_outcomes: [],
  coverage: { supported: 0, partial: 0, unsupported: 0, error: 0 },
};

// Module-level singleton (operation-queue bridge pattern): sync results of
// BACKGROUND scheduled update checks into the store, no matter which page
// is mounted when the event arrives.
let scheduledBridgeStarted = false;

async function ensureScheduledUpdateBridge(): Promise<void> {
  if (scheduledBridgeStarted || !tauri.isTauri()) return;
  scheduledBridgeStarted = true;
  try {
    await tauri.listenUpdateCheckCompleted((summary) => {
      const store = usePackageStore.getState();
      store.setAvailableUpdates(summary.updates);
      store.setUpdateCheckErrors(summary.errors);
      store.setUpdateCheckProviderOutcomes(summary.provider_outcomes ?? []);
      store.setUpdateCheckCoverage(
        summary.coverage ?? { supported: 0, partial: 0, unsupported: 0, error: 0 },
      );
      store.setLastUpdateCheck(Date.now());
    });
  } catch {
    // Allow a later mount to retry (e.g. listener setup raced app init).
    scheduledBridgeStarted = false;
  }
}

/** Test-only reset for the module-level bridge singleton. */
export function resetScheduledUpdateBridgeForTests(): void {
  scheduledBridgeStarted = false;
}

export function usePackageUpdates() {
  // Background-check results must reach the store regardless of which
  // consumer mounted first.
  useEffect(() => {
    void ensureScheduledUpdateBridge();
  }, []);

  const setAvailableUpdates = usePackageStore((s) => s.setAvailableUpdates);
  const setIsCheckingUpdates = usePackageStore((s) => s.setIsCheckingUpdates);
  const setUpdateCheckProgress = usePackageStore((s) => s.setUpdateCheckProgress);
  const setUpdateCheckErrors = usePackageStore((s) => s.setUpdateCheckErrors);
  const setUpdateCheckProviderOutcomes = usePackageStore((s) => s.setUpdateCheckProviderOutcomes);
  const setUpdateCheckCoverage = usePackageStore((s) => s.setUpdateCheckCoverage);
  const setLastUpdateCheck = usePackageStore((s) => s.setLastUpdateCheck);

  const checkUpdates = useCallback(async (
    options: CheckPackageUpdatesOptions = {}
  ): Promise<UpdateCheckSummary> => {
    const {
      packages,
      providerId,
      syncStore = true,
      onProgress,
    } = options;

    if (!tauri.isTauri()) {
      return EMPTY_SUMMARY;
    }

    if (syncStore) {
      setIsCheckingUpdates(true);
      setUpdateCheckProgress(null);
      setUpdateCheckErrors([]);
      setUpdateCheckProviderOutcomes([]);
      setUpdateCheckCoverage(null);
    }

    let unlisten: (() => void) | null = null;
    try {
      if (syncStore || onProgress) {
        unlisten = await tauri.listenUpdateCheckProgress((progress) => {
          if (syncStore) {
            setUpdateCheckProgress(progress);
          }
          onProgress?.(progress);
        });
      }

      const summary = await tauri.checkUpdates(packages);
      const updates = providerId
        ? summary.updates.filter((update) => update.provider === providerId)
        : summary.updates;
      const filteredSummary: UpdateCheckSummary = {
        ...summary,
        updates,
      };

      if (syncStore) {
        setAvailableUpdates(filteredSummary.updates);
        setUpdateCheckErrors(filteredSummary.errors);
        setUpdateCheckProviderOutcomes(filteredSummary.provider_outcomes ?? []);
        setUpdateCheckCoverage(filteredSummary.coverage ?? { supported: 0, partial: 0, unsupported: 0, error: 0 });
        setLastUpdateCheck(Date.now());
      }

      return filteredSummary;
    } finally {
      if (syncStore) {
        setIsCheckingUpdates(false);
      }
      unlisten?.();
    }
  }, [
    setAvailableUpdates,
    setIsCheckingUpdates,
    setUpdateCheckErrors,
    setUpdateCheckProviderOutcomes,
    setUpdateCheckCoverage,
    setUpdateCheckProgress,
    setLastUpdateCheck,
  ]);

  return {
    checkUpdates,
  };
}

/**
 * Dashboard-facing wrapper around {@link usePackageUpdates}: subscribes to
 * the update-check store slices (including the high-frequency progress
 * field), derives display helpers, tracks a local error, and auto-checks on
 * mount when the last check is stale.
 *
 * Kept separate from `usePackageUpdates` so that imperative consumers
 * (use-packages, use-provider-detail) do not pick up progress-event
 * re-renders they don't need.
 */
export function useUpdateCheck(): UseUpdateCheckReturn {
  const availableUpdates = usePackageStore((s) => s.availableUpdates);
  const isCheckingUpdates = usePackageStore((s) => s.isCheckingUpdates);
  const updateCheckProgress = usePackageStore((s) => s.updateCheckProgress);
  const lastUpdateCheck = usePackageStore((s) => s.lastUpdateCheck);
  const { checkUpdates } = usePackageUpdates();

  const [error, setError] = useState<string | null>(null);

  const handleCheckUpdates = useCallback(async () => {
    if (!tauri.isTauri()) return;
    setError(null);
    try {
      await checkUpdates();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [checkUpdates]);

  // Auto-check on mount if last check was >1 hour ago
  useEffect(() => {
    if (!tauri.isTauri()) return;
    const oneHour = 60 * 60 * 1000;
    if (!lastUpdateCheck || Date.now() - lastUpdateCheck > oneHour) {
      const timer = setTimeout(() => {
        handleCheckUpdates();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [lastUpdateCheck, handleCheckUpdates]);

  const progressPercent = updateCheckProgress
    ? updateCheckProgress.total > 0
      ? Math.round((updateCheckProgress.current / updateCheckProgress.total) * 100)
      : 0
    : 0;

  const lastCheckFormatted = lastUpdateCheck
    ? new Date(lastUpdateCheck).toLocaleTimeString()
    : null;

  return {
    availableUpdates,
    isCheckingUpdates,
    updateCheckProgress,
    lastUpdateCheck,
    error,
    progressPercent,
    lastCheckFormatted,
    handleCheckUpdates,
  };
}
