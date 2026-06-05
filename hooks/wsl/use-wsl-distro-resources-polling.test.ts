import { act, renderHook, waitFor } from '@testing-library/react';
import { useWslDistroResourcesPolling } from './use-wsl-distro-resources-polling';
import type { WslDistroResources } from '@/types/tauri';

function makeSample(overrides: Partial<WslDistroResources> = {}): WslDistroResources {
  return {
    memTotalKb: 16_000_000,
    memUsedKb: 4_000_000,
    swapTotalKb: 4_000_000,
    swapUsedKb: 100_000,
    cpuCount: 8,
    loadAvg: [0.5, 0.4, 0.3],
    ...overrides,
  } as WslDistroResources;
}

describe('useWslDistroResourcesPolling', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns idle when getDistroResources is not provided', () => {
    const { result } = renderHook(() =>
      useWslDistroResourcesPolling({
        distroName: 'Ubuntu',
        isRunning: true,
        getDistroResources: undefined,
      }),
    );

    expect(result.current.status).toBe('unavailable');
    expect(result.current.current).toBeNull();
    expect(result.current.history).toEqual([]);
  });

  it('skips polling when distro is not running', () => {
    const getDistroResources = jest.fn().mockResolvedValue(makeSample());

    renderHook(() =>
      useWslDistroResourcesPolling({
        distroName: 'Ubuntu',
        isRunning: false,
        getDistroResources,
      }),
    );

    expect(getDistroResources).not.toHaveBeenCalled();
  });

  it('fetches the initial sample once when running', async () => {
    const sample = makeSample({ memUsedKb: 5_000_000 });
    const getDistroResources = jest.fn().mockResolvedValue(sample);

    const { result } = renderHook(() =>
      useWslDistroResourcesPolling({
        distroName: 'Ubuntu',
        isRunning: true,
        getDistroResources,
      }),
    );

    await waitFor(() => {
      expect(result.current.status).toBe('success');
    });

    expect(getDistroResources).toHaveBeenCalledTimes(1);
    expect(result.current.current).toEqual(sample);
    expect(result.current.history).toHaveLength(1);
    expect(result.current.lastUpdatedAt).not.toBeNull();
  });

  it('keeps a bounded history when autoRefresh ticks repeatedly', async () => {
    const samples = [
      makeSample({ memUsedKb: 1_000_000 }),
      makeSample({ memUsedKb: 2_000_000 }),
      makeSample({ memUsedKb: 3_000_000 }),
      makeSample({ memUsedKb: 4_000_000 }),
    ];
    let callIndex = 0;
    const getDistroResources = jest.fn().mockImplementation(() => {
      const next = samples[Math.min(callIndex, samples.length - 1)] ?? null;
      callIndex += 1;
      return Promise.resolve(next);
    });

    const { result } = renderHook(() =>
      useWslDistroResourcesPolling({
        distroName: 'Ubuntu',
        isRunning: true,
        getDistroResources,
        autoRefresh: true,
        intervalMs: 1000,
        historyPoints: 3,
      }),
    );

    await waitFor(() => {
      expect(result.current.history).toHaveLength(1);
    });

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await waitFor(() => expect(result.current.history).toHaveLength(2));

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await waitFor(() => expect(result.current.history).toHaveLength(3));

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await waitFor(() => {
      expect(result.current.history).toHaveLength(3);
      expect(result.current.current?.memUsedKb).toBe(4_000_000);
    });
  });

  it('reports unavailable when getDistroResources rejects', async () => {
    const getDistroResources = jest.fn().mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() =>
      useWslDistroResourcesPolling({
        distroName: 'Ubuntu',
        isRunning: true,
        getDistroResources,
      }),
    );

    await waitFor(() => {
      expect(result.current.status).toBe('unavailable');
    });
    expect(result.current.current).toBeNull();
  });

  it('resets history when distroName changes', async () => {
    const getDistroResources = jest.fn().mockResolvedValue(makeSample());

    const { result, rerender } = renderHook(
      ({ name }) =>
        useWslDistroResourcesPolling({
          distroName: name,
          isRunning: true,
          getDistroResources,
        }),
      { initialProps: { name: 'Ubuntu' } },
    );

    await waitFor(() => expect(result.current.history).toHaveLength(1));

    rerender({ name: 'Debian' });

    expect(result.current.history).toEqual([]);
    expect(result.current.current).toBeNull();
  });

  it('skips self-polling when hasSnapshotInfo is true', async () => {
    const getDistroResources = jest.fn().mockResolvedValue(makeSample());

    renderHook(() =>
      useWslDistroResourcesPolling({
        distroName: 'Ubuntu',
        isRunning: true,
        getDistroResources,
        hasSnapshotInfo: true,
      }),
    );

    await Promise.resolve();
    expect(getDistroResources).not.toHaveBeenCalled();
  });

  it('refresh() triggers an immediate sample', async () => {
    const sample = makeSample({ memUsedKb: 9_999_999 });
    const getDistroResources = jest.fn().mockResolvedValue(sample);

    const { result } = renderHook(() =>
      useWslDistroResourcesPolling({
        distroName: 'Ubuntu',
        isRunning: true,
        getDistroResources,
      }),
    );

    await waitFor(() => expect(result.current.status).toBe('success'));

    getDistroResources.mockClear();
    act(() => {
      result.current.refresh();
    });

    await waitFor(() => expect(getDistroResources).toHaveBeenCalledTimes(1));
  });
});
