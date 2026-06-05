'use client';

import { useQuery } from '@tanstack/react-query';
import * as tauri from '@/lib/tauri';
import { packagesQueryKeys } from '@/lib/query-client';

export interface UsePackageSearchOptions {
  query: string;
  provider?: string;
  enabled?: boolean;
}

export function usePackageSearchQuery({ query, provider, enabled }: UsePackageSearchOptions) {
  const normalized = query.trim();
  return useQuery({
    queryKey: packagesQueryKeys.search({ query: normalized, provider }),
    queryFn: () => tauri.packageSearch(normalized, provider),
    enabled: normalized.length > 0 && (enabled ?? tauri.isTauri()),
    staleTime: 60 * 1000,
  });
}

export interface UsePackageSuggestionsOptions {
  query: string;
  limit?: number;
  enabled?: boolean;
}

export function usePackageSuggestionsQuery({
  query,
  limit = 10,
  enabled,
}: UsePackageSuggestionsOptions) {
  const normalized = query.trim();
  return useQuery({
    queryKey: packagesQueryKeys.suggestions(normalized),
    queryFn: () => tauri.searchSuggestions(normalized, limit),
    enabled: normalized.length >= 2 && (enabled ?? tauri.isTauri()),
    staleTime: 30 * 1000,
  });
}
