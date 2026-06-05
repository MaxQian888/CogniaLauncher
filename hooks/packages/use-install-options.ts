'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as tauri from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { toast } from 'sonner';
import type { InstallOptionsView, PackageInstallOptions } from '@/types/tauri';

/**
 * Per-package install options persistence (two layers: provider defaults +
 * package overrides). `packageName` omitted addresses the provider layer.
 *
 * Also tracks the set of "provider/package" keys with custom options so list
 * rows can render a badge without one IPC call per row.
 */
export function useInstallOptions() {
  const [overrideKeys, setOverrideKeys] = useState<Set<string>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshOverrideKeys = useCallback(async (): Promise<Set<string>> => {
    try {
      const keys = await tauri.installOptionsListOverrides();
      const next = new Set(keys);
      if (mountedRef.current) setOverrideKeys(next);
      return next;
    } catch (error) {
      console.error('Failed to load install option overrides:', error);
      return new Set();
    }
  }, []);

  const getOptions = useCallback(
    async (
      provider: string,
      packageName?: string,
    ): Promise<InstallOptionsView | null> => {
      try {
        return await tauri.installOptionsGet(provider, packageName);
      } catch (error) {
        toast.error(formatError(error));
        return null;
      }
    },
    [],
  );

  const setOptions = useCallback(
    async (
      options: PackageInstallOptions,
      provider: string,
      packageName?: string,
    ): Promise<boolean> => {
      try {
        await tauri.installOptionsSet(options, provider, packageName);
        await refreshOverrideKeys();
        return true;
      } catch (error) {
        toast.error(formatError(error));
        return false;
      }
    },
    [refreshOverrideKeys],
  );

  const resetOptions = useCallback(
    async (provider: string, packageName?: string): Promise<boolean> => {
      try {
        const removed = await tauri.installOptionsReset(provider, packageName);
        await refreshOverrideKeys();
        return removed;
      } catch (error) {
        toast.error(formatError(error));
        return false;
      }
    },
    [refreshOverrideKeys],
  );

  /** Whether a package has its own custom options entry (badge rendering). */
  const hasCustomOptions = useCallback(
    (provider: string, packageName: string): boolean =>
      overrideKeys.has(
        `${provider.trim().toLowerCase()}/${packageName.trim().toLowerCase()}`,
      ),
    [overrideKeys],
  );

  return {
    overrideKeys,
    refreshOverrideKeys,
    getOptions,
    setOptions,
    resetOptions,
    hasCustomOptions,
  };
}
