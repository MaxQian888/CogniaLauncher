import { renderHook, waitFor } from '@testing-library/react';
import { useWritablePinSources } from './use-writable-pin-sources';

jest.mock('@/lib/tauri', () => ({
  isTauri: jest.fn(() => true),
  envWritablePinSources: jest.fn(),
}));

import * as tauri from '@/lib/tauri';
import type { WritablePinSource } from '@/lib/tauri';

const mockIsTauri = tauri.isTauri as jest.MockedFunction<typeof tauri.isTauri>;
const mockEnvWritablePinSources =
  tauri.envWritablePinSources as jest.MockedFunction<
    typeof tauri.envWritablePinSources
  >;

const SOURCES: WritablePinSource[] = [
  {
    source: '.nvmrc',
    fileName: '.nvmrc',
    kind: 'plainVersion',
    exists: true,
    recommended: true,
  },
  {
    source: 'package.json (volta.node)',
    fileName: 'package.json',
    kind: 'json',
    exists: true,
    recommended: false,
  },
];

describe('useWritablePinSources', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
  });

  it('returns empty without a project path', () => {
    const { result } = renderHook(() => useWritablePinSources('node', '  '));
    expect(result.current.sources).toEqual([]);
    expect(mockEnvWritablePinSources).not.toHaveBeenCalled();
  });

  it('returns empty outside Tauri', () => {
    mockIsTauri.mockReturnValue(false);
    const { result } = renderHook(() =>
      useWritablePinSources('node', 'D:\\proj'),
    );
    expect(result.current.sources).toEqual([]);
    expect(mockEnvWritablePinSources).not.toHaveBeenCalled();
  });

  it('fetches sources and surfaces the recommended one', async () => {
    mockEnvWritablePinSources.mockResolvedValue(SOURCES);
    const { result } = renderHook(() =>
      useWritablePinSources('node', 'D:\\proj'),
    );
    await waitFor(() => {
      expect(result.current.sources).toHaveLength(2);
    });
    expect(result.current.recommended?.source).toBe('.nvmrc');
    expect(mockEnvWritablePinSources).toHaveBeenCalledWith('node', 'D:\\proj');
  });

  it('caches per envType+projectPath', async () => {
    mockEnvWritablePinSources.mockResolvedValue(SOURCES);
    const { result, rerender } = renderHook(
      ({ path }) => useWritablePinSources('node', path),
      { initialProps: { path: 'D:\\proj' } },
    );
    await waitFor(() => {
      expect(result.current.sources).toHaveLength(2);
    });

    rerender({ path: 'D:\\other' });
    await waitFor(() => {
      expect(mockEnvWritablePinSources).toHaveBeenCalledTimes(2);
    });

    // Back to the first path: served from cache, no third fetch.
    rerender({ path: 'D:\\proj' });
    await waitFor(() => {
      expect(result.current.sources).toHaveLength(2);
    });
    expect(mockEnvWritablePinSources).toHaveBeenCalledTimes(2);
  });

  it('returns empty on fetch failure', async () => {
    mockEnvWritablePinSources.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() =>
      useWritablePinSources('node', 'D:\\proj'),
    );
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.sources).toEqual([]);
    expect(result.current.recommended).toBeNull();
  });
});
