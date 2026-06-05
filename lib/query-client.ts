import { QueryClient } from '@tanstack/react-query';

let _client: QueryClient | null = null;

export function getQueryClient(): QueryClient {
  if (!_client) {
    _client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 30 * 1000,
          gcTime: 5 * 60 * 1000,
          refetchOnWindowFocus: false,
          refetchOnReconnect: false,
          retry: 1,
        },
        mutations: {
          retry: 0,
        },
      },
    });
  }
  return _client;
}

export const packagesQueryKeys = {
  all: ['packages'] as const,
  search: (params: { query: string; provider?: string }) =>
    [...packagesQueryKeys.all, 'search', params] as const,
  advancedSearch: (params: Record<string, unknown>) =>
    [...packagesQueryKeys.all, 'advanced-search', params] as const,
  suggestions: (query: string) =>
    [...packagesQueryKeys.all, 'suggestions', query] as const,
  installed: (provider?: string) =>
    [...packagesQueryKeys.all, 'installed', { provider: provider ?? null }] as const,
  info: (name: string, provider?: string) =>
    [...packagesQueryKeys.all, 'info', { name, provider: provider ?? null }] as const,
  versions: (name: string, provider?: string) =>
    [...packagesQueryKeys.all, 'versions', { name, provider: provider ?? null }] as const,
  providers: () => [...packagesQueryKeys.all, 'providers'] as const,
  pinned: () => [...packagesQueryKeys.all, 'pinned'] as const,
};
