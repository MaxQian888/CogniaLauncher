'use client';

import { useQuery } from '@tanstack/react-query';
import * as tauri from '@/lib/tauri';
import { packagesQueryKeys } from '@/lib/query-client';

export interface UseProvidersQueryOptions {
  enabled?: boolean;
}

export function useProvidersQuery(options: UseProvidersQueryOptions = {}) {
  return useQuery({
    queryKey: packagesQueryKeys.providers(),
    queryFn: () => tauri.providerList(),
    staleTime: 10 * 60 * 1000,
    enabled: options.enabled ?? tauri.isTauri(),
  });
}
