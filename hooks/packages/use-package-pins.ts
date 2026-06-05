'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as tauri from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { toast } from 'sonner';
import type { IgnoredUpdate, PackagePin, PinKind } from '@/types/tauri';
import type { SetPinInput } from '@/types/packages';

/**
 * Three-tier package pins (pinning / blocking / gating) and ignored updates.
 *
 * Wraps the `pin_*` / `ignored_update_*` backend commands and keeps a local
 * snapshot for badge rendering. Mutations refresh the snapshot in place.
 */
export function usePackagePins() {
  const [pins, setPins] = useState<PackagePin[]>([]);
  const [ignoredUpdates, setIgnoredUpdates] = useState<IgnoredUpdate[]>([]);
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshPins = useCallback(async (): Promise<PackagePin[]> => {
    try {
      const result = await tauri.pinList();
      if (mountedRef.current) setPins(result);
      return result;
    } catch (error) {
      console.error('Failed to load pins:', error);
      return [];
    }
  }, []);

  const refreshIgnored = useCallback(async (): Promise<IgnoredUpdate[]> => {
    try {
      const result = await tauri.ignoredUpdateList();
      if (mountedRef.current) setIgnoredUpdates(result);
      return result;
    } catch (error) {
      console.error('Failed to load ignored updates:', error);
      return [];
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([refreshPins(), refreshIgnored()]);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [refreshPins, refreshIgnored]);

  const setPin = useCallback(
    async (input: SetPinInput): Promise<PackagePin | null> => {
      try {
        const pin = await tauri.pinSet(
          input.name,
          input.kind,
          input.gatedVersionPattern,
          input.note,
        );
        await refreshPins();
        return pin;
      } catch (error) {
        toast.error(formatError(error));
        return null;
      }
    },
    [refreshPins],
  );

  const removePin = useCallback(
    async (name: string): Promise<boolean> => {
      try {
        const removed = await tauri.pinRemove(name);
        await refreshPins();
        return removed;
      } catch (error) {
        toast.error(formatError(error));
        return false;
      }
    },
    [refreshPins],
  );

  const ignoreUpdate = useCallback(
    async (name: string, ignoredVersion: string): Promise<boolean> => {
      try {
        await tauri.ignoredUpdateAdd(name, ignoredVersion);
        await refreshIgnored();
        return true;
      } catch (error) {
        toast.error(formatError(error));
        return false;
      }
    },
    [refreshIgnored],
  );

  const unignoreUpdate = useCallback(
    async (name: string, ignoredVersion?: string): Promise<boolean> => {
      try {
        const removed = await tauri.ignoredUpdateRemove(name, ignoredVersion);
        await refreshIgnored();
        return removed;
      } catch (error) {
        toast.error(formatError(error));
        return false;
      }
    },
    [refreshIgnored],
  );

  /** Find the pin matching a package: provider-qualified wins over any-provider. */
  const findPin = useCallback(
    (name: string, provider?: string | null): PackagePin | undefined => {
      const normalizedName = name.trim().toLowerCase();
      const normalizedProvider = provider?.trim().toLowerCase() ?? '';
      let anyProviderMatch: PackagePin | undefined;
      for (const pin of pins) {
        if (pin.package !== normalizedName) continue;
        if (pin.provider && pin.provider === normalizedProvider) return pin;
        if (!pin.provider) anyProviderMatch = pin;
      }
      return anyProviderMatch;
    },
    [pins],
  );

  /** The pin kind for a package, if pinned. */
  const getPinKind = useCallback(
    (name: string, provider?: string | null): PinKind | undefined =>
      findPin(name, provider)?.kind,
    [findPin],
  );

  return {
    pins,
    ignoredUpdates,
    loading,
    refresh,
    refreshPins,
    refreshIgnored,
    setPin,
    removePin,
    ignoreUpdate,
    unignoreUpdate,
    findPin,
    getPinKind,
  };
}
