'use client';

import { useQuery } from '@tanstack/react-query';
import * as tauri from '@/lib/tauri';
import { packagesQueryKeys } from '@/lib/query-client';
import type {
  UsePackageSearchOptions,
  UsePackageSuggestionsOptions,
} from '@/types/packages';

export function usePackageSearchQuery({ query, provider, enabled }: UsePackageSearchOptions) {
  const normalized = query.trim();
  return useQuery({
    queryKey: packagesQueryKeys.search({ query: normalized, provider }),
    queryFn: () => tauri.packageSearch(normalized, provider),
    enabled: normalized.length > 0 && (enabled ?? tauri.isTauri()),
    staleTime: 60 * 1000,
  });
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
