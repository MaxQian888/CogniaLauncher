import { renderHook, act, waitFor } from '@testing-library/react';
import {
  useOperationQueue,
  __resetOperationQueueBridgeForTests,
} from './use-operation-queue';
import { useOperationsStore } from '@/lib/stores/operations';
import type { Operation } from '@/types/operations';

const mockIsTauri = jest.fn();
const mockQueueEnqueue = jest.fn();
const mockQueueList = jest.fn();
const mockQueueCancel = jest.fn();
const mockQueueRetry = jest.fn();
const mockQueuePromote = jest.fn();
const mockQueueDemote = jest.fn();
const mockQueueClearFinished = jest.fn();
const mockQueueSetMaxParallel = jest.fn();
const mockListenOperationQueueChanged = jest.fn();
const mockListenOperationProgress = jest.fn();

jest.mock('@/lib/tauri', () => ({
  isTauri: () => mockIsTauri(),
  queueEnqueue: (...args: unknown[]) => mockQueueEnqueue(...args),
  queueList: (...args: unknown[]) => mockQueueList(...args),
  queueCancel: (...args: unknown[]) => mockQueueCancel(...args),
  queueRetry: (...args: unknown[]) => mockQueueRetry(...args),
  queuePromote: (...args: unknown[]) => mockQueuePromote(...args),
  queueDemote: (...args: unknown[]) => mockQueueDemote(...args),
  queueClearFinished: (...args: unknown[]) => mockQueueClearFinished(...args),
  queueSetMaxParallel: (...args: unknown[]) => mockQueueSetMaxParallel(...args),
  listenOperationQueueChanged: (...args: unknown[]) =>
    mockListenOperationQueueChanged(...args),
  listenOperationProgress: (...args: unknown[]) =>
    mockListenOperationProgress(...args),
}));

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock('sonner', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

function op(id: string, status: Operation['status']): Operation {
  return {
    id,
    kind: 'install',
    provider: 'npm',
    package: `pkg-${id}`,
    version: null,
    global: true,
    force: false,
    install_options: {},
    status,
    error: null,
    resolved_version: null,
    attempts: [],
    created_at: '2026-06-05T00:00:00Z',
    updated_at: '2026-06-05T00:00:00Z',
  };
}

describe('useOperationQueue', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetOperationQueueBridgeForTests();
    useOperationsStore.setState({
      operations: [],
      progressMap: {},
      parallelism: 1,
      isPanelOpen: false,
    });
    mockIsTauri.mockReturnValue(true);
    mockQueueList.mockResolvedValue([]);
    mockListenOperationQueueChanged.mockResolvedValue(jest.fn());
    mockListenOperationProgress.mockResolvedValue(jest.fn());
  });

  it('arms the queue bridge once and loads the initial snapshot', async () => {
    mockQueueList.mockResolvedValue([op('1', 'in_queue')]);

    const first = renderHook(() => useOperationQueue());
    const second = renderHook(() => useOperationQueue());

    await waitFor(() => {
      expect(first.result.current.operations).toHaveLength(1);
    });
    expect(mockListenOperationQueueChanged).toHaveBeenCalledTimes(1);
    expect(mockListenOperationProgress).toHaveBeenCalledTimes(1);
    expect(mockQueueList).toHaveBeenCalledTimes(1);

    first.unmount();
    second.unmount();
  });

  it('partitions operations into queued/running/finished and counts the badge', async () => {
    const { result } = renderHook(() => useOperationQueue());
    act(() => {
      useOperationsStore.getState().setOperations([
        op('q', 'in_queue'),
        op('r', 'running'),
        op('s', 'succeeded'),
        op('f', 'failed'),
      ]);
    });

    expect(result.current.queued.map((o) => o.id)).toEqual(['q']);
    expect(result.current.running.map((o) => o.id)).toEqual(['r']);
    expect(result.current.finished.map((o) => o.id)).toEqual(['s', 'f']);
    expect(result.current.badgeCount).toBe(2);
  });

  it('enqueueInstall sends specs and opens the panel', async () => {
    mockQueueEnqueue.mockResolvedValue([op('1', 'in_queue')]);

    const { result } = renderHook(() => useOperationQueue());
    await act(async () => {
      await result.current.enqueueInstall(['npm:typescript@5.4.5'], {
        global: true,
      });
    });

    expect(mockQueueEnqueue).toHaveBeenCalledWith([
      {
        spec: 'npm:typescript@5.4.5',
        kind: 'install',
        global: true,
        force: undefined,
      },
    ]);
    expect(useOperationsStore.getState().isPanelOpen).toBe(true);
  });

  it('retry forwards the retry mode', async () => {
    mockQueueRetry.mockResolvedValue(true);
    const { result } = renderHook(() => useOperationQueue());
    await act(async () => {
      expect(await result.current.retry('op-1', 'retry_as_admin')).toBe(true);
    });
    expect(mockQueueRetry).toHaveBeenCalledWith('op-1', 'retry_as_admin');
  });

  it('setParallelism persists the backend setting and mirrors locally', async () => {
    mockQueueSetMaxParallel.mockResolvedValue(undefined);
    const { result } = renderHook(() => useOperationQueue());
    await act(async () => {
      expect(await result.current.setParallelism(4)).toBe(true);
    });
    expect(mockQueueSetMaxParallel).toHaveBeenCalledWith(4);
    expect(useOperationsStore.getState().parallelism).toBe(4);
  });
});
