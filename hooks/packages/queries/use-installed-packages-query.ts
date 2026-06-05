'use client';

import { useQuery } from '@tanstack/react-query';
import * as tauri from '@/lib/tauri';
import { packagesQueryKeys } from '@/lib/query-client';
import { usePackageStore } from '@/lib/stores/packages';
import { useEffect } from 'react';

export interface UseInstalledPackagesQueryOptions {
  provider?: string;
  enabled?: boolean;
  force?: boolean;
}

export function useInstalledPackagesQuery(options: UseInstalledPackagesQueryOptions = {}) {
  const { provider, enabled, force } = options;
  const setInstalledPackages = usePackageStore((s) => s.setInstalledPackages);
  const setLastScanTimestamp = usePackageStore((s) => s.setLastScanTimestamp);

  const query = useQuery({
    queryKey: packagesQueryKeys.installed(provider),
    queryFn: async () => {
      const packages = await tauri.packageList(provider, force);
      return packages;
    },
    staleTime: 5 * 60 * 1000,
    enabled: enabled ?? tauri.isTauri(),
  });

  useEffect(() => {
    if (query.data && !provider) {
      setInstalledPackages(query.data);
      setLastScanTimestamp(Date.now());
    }
  }, [query.data, provider, setInstalledPackages, setLastScanTimestamp]);

  return query;
}
