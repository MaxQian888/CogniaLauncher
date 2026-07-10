import { renderHook, waitFor, act } from '@testing-library/react';
import { useSpecResolver } from './use-spec-resolver';

jest.mock('@/lib/tauri', () => ({
  isTauri: jest.fn(() => true),
  envResolveVersion: jest.fn(),
}));

import * as tauri from '@/lib/tauri';
import type { ResolvedVersion } from '@/lib/tauri';

const mockIsTauri = tauri.isTauri as jest.MockedFunction<typeof tauri.isTauri>;
const mockEnvResolveVersion = tauri.envResolveVersion as jest.MockedFunction<
  typeof tauri.envResolveVersion
>;

function resolved(input: string, version: string): ResolvedVersion {
  return {
    input,
    kind: 'prefix',
    version,
    candidates: [],
    isPrerelease: false,
    satisfiable: true,
    message: null,
  };
}

describe('useSpecResolver', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockIsTauri.mockReturnValue(true);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does nothing for an empty spec', () => {
    const { result } = renderHook(() => useSpecResolver('node', '   '));
    expect(result.current.resolved).toBeNull();
    expect(result.current.resolving).toBe(false);
    expect(mockEnvResolveVersion).not.toHaveBeenCalled();
  });

  it('does nothing outside Tauri', () => {
    mockIsTauri.mockReturnValue(false);
    const { result } = renderHook(() => useSpecResolver('node', '20'));
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(result.current.resolved).toBeNull();
    expect(mockEnvResolveVersion).not.toHaveBeenCalled();
  });

  it('debounces and resolves the spec', async () => {
    mockEnvResolveVersion.mockResolvedValue(resolved('20', '20.12.2'));
    const { result } = renderHook(() => useSpecResolver('node', '20'));

    expect(result.current.resolving).toBe(true);
    expect(mockEnvResolveVersion).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(result.current.resolved?.version).toBe('20.12.2');
    });
    expect(result.current.resolving).toBe(false);
    expect(mockEnvResolveVersion).toHaveBeenCalledWith(
      'node',
      '20',
      undefined,
      undefined,
      undefined,
    );
  });

  it('passes the providerId and project path through', async () => {
    mockEnvResolveVersion.mockResolvedValue(resolved('20', '20.12.2'));
    renderHook(() => useSpecResolver('node', '20', 'fnm', 'D:/proj'));
    act(() => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => {
      expect(mockEnvResolveVersion).toHaveBeenCalledWith(
        'node',
        '20',
        'fnm',
        undefined,
        'D:/proj',
      );
    });
  });

  it('drops stale responses when the spec changes quickly', async () => {
    let resolveFirst: (value: ResolvedVersion) => void = () => {};
    mockEnvResolveVersion
      .mockImplementationOnce(
        () => new Promise((resolve) => {
          resolveFirst = resolve;
        }),
      )
      .mockResolvedValueOnce(resolved('22', '22.2.0'));

    const { result, rerender } = renderHook(
      ({ spec }) => useSpecResolver('node', spec),
      { initialProps: { spec: '20' } },
    );

    act(() => {
      jest.advanceTimersByTime(300);
    });

    rerender({ spec: '22' });
    act(() => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(result.current.resolved?.version).toBe('22.2.0');
    });

    // Late first response must not overwrite the newer result.
    act(() => {
      resolveFirst(resolved('20', '20.12.2'));
    });
    expect(result.current.resolved?.version).toBe('22.2.0');
  });

  it('clears state on resolve failure', async () => {
    mockEnvResolveVersion.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useSpecResolver('node', '20'));
    act(() => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => {
      expect(result.current.resolving).toBe(false);
    });
    expect(result.current.resolved).toBeNull();
  });

  it('marks a changed spec as resolving again until its own result lands', async () => {
    mockEnvResolveVersion.mockResolvedValue(resolved('20', '20.12.2'));
    const { result, rerender } = renderHook(
      ({ spec }) => useSpecResolver('node', spec),
      { initialProps: { spec: '20' } },
    );
    act(() => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => {
      expect(result.current.resolved).not.toBeNull();
    });

    // New spec: previous resolution is stale -> hidden, resolving again.
    rerender({ spec: '22' });
    expect(result.current.resolved).toBeNull();
    expect(result.current.resolving).toBe(true);
  });
});
