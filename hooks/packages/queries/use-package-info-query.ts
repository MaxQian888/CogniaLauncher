'use client';

import { useQuery } from '@tanstack/react-query';
import * as tauri from '@/lib/tauri';
import { packagesQueryKeys } from '@/lib/query-client';

export interface UsePackageInfoQueryOptions {
  name: string | null;
  provider?: string | null;
  enabled?: boolean;
}

export function usePackageInfoQuery({ name, provider, enabled }: UsePackageInfoQueryOptions) {
  return useQuery({
    queryKey: packagesQueryKeys.info(name ?? '', provider ?? undefined),
    queryFn: () => tauri.packageInfo(name as string, provider ?? undefined),
    enabled: Boolean(name) && (enabled ?? tauri.isTauri()),
    staleTime: 60 * 1000,
  });
}

export function usePackageVersionsQuery({ name, provider, enabled }: UsePackageInfoQueryOptions) {
  return useQuery({
    queryKey: packagesQueryKeys.versions(name ?? '', provider ?? undefined),
    queryFn: () => tauri.packageVersions(name as string, provider ?? undefined),
    enabled: Boolean(name) && (enabled ?? tauri.isTauri()),
    staleTime: 5 * 60 * 1000,
  });
}
