'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as tauri from '@/lib/tauri';
import { packagesQueryKeys } from '@/lib/query-client';
import { usePackageStore } from '@/lib/stores/packages';
import { formatError } from '@/lib/errors';

/**
 * Invalidates all package-related queries. Use after install/uninstall/update/rollback.
 */
function useInvalidatePackages() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: packagesQueryKeys.all });
  };
}

export function useInstallPackagesMutation() {
  const invalidate = useInvalidatePackages();
  const addInstalling = usePackageStore((s) => s.addInstalling);
  const removeInstalling = usePackageStore((s) => s.removeInstalling);
  const setError = usePackageStore((s) => s.setError);

  return useMutation({
    mutationFn: async (packages: string[]) => {
      packages.forEach((p) => addInstalling(p));
      try {
        const installed = await tauri.packageInstall(packages);
        return installed;
      } finally {
        packages.forEach((p) => removeInstalling(p));
      }
    },
    onSuccess: () => invalidate(),
    onError: (err) => setError(formatError(err)),
  });
}

export function useUninstallPackagesMutation() {
  const invalidate = useInvalidatePackages();
  const setError = usePackageStore((s) => s.setError);

  return useMutation({
    mutationFn: (packages: string[]) => tauri.packageUninstall(packages),
    onSuccess: () => invalidate(),
    onError: (err) => setError(formatError(err)),
  });
}

export function usePinPackageMutation() {
  const queryClient = useQueryClient();
  const setError = usePackageStore((s) => s.setError);

  return useMutation({
    mutationFn: ({ name, version }: { name: string; version?: string }) =>
      tauri.packagePin(name, version),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: packagesQueryKeys.pinned() });
    },
    onError: (err) => setError(formatError(err)),
  });
}

export function useUnpinPackageMutation() {
  const queryClient = useQueryClient();
  const setError = usePackageStore((s) => s.setError);

  return useMutation({
    mutationFn: (name: string) => tauri.packageUnpin(name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: packagesQueryKeys.pinned() });
    },
    onError: (err) => setError(formatError(err)),
  });
}
