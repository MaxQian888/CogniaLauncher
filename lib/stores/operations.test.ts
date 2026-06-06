import { useOperationsStore } from './operations';
import type { Operation } from '@/types/operations';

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

describe('useOperationsStore', () => {
  beforeEach(() => {
    useOperationsStore.setState({
      operations: [],
      progressMap: {},
      parallelism: 1,
      isPanelOpen: false,
    });
  });

  it('badge counts only non-terminal operations', () => {
    useOperationsStore.getState().setOperations([
      op('1', 'in_queue'),
      op('2', 'running'),
      op('3', 'succeeded'),
      op('4', 'failed'),
      op('5', 'canceled'),
      op('6', 'interrupted'),
    ]);
    expect(useOperationsStore.getState().getBadgeCount()).toBe(2);
  });

  it('drops progress entries for terminal or removed operations', () => {
    const store = useOperationsStore.getState();
    store.setOperations([op('1', 'running'), op('2', 'running')]);
    store.updateOperationProgress({
      operationId: '1',
      package: 'pkg-1',
      stage: 'downloading',
      progressPercent: 50,
      message: '',
      downloadedBytes: 10,
      totalBytes: 20,
    });
    store.updateOperationProgress({
      operationId: '2',
      package: 'pkg-2',
      stage: 'installing',
      progressPercent: 80,
      message: '',
      downloadedBytes: 0,
      totalBytes: null,
    });

    // op 1 finishes, op 2 keeps running
    useOperationsStore
      .getState()
      .setOperations([op('1', 'succeeded'), op('2', 'running')]);

    const { progressMap } = useOperationsStore.getState();
    expect(progressMap['1']).toBeUndefined();
    expect(progressMap['2']).toBeDefined();
  });

  it('clamps parallelism to 1-8', () => {
    const store = useOperationsStore.getState();
    store.setParallelism(0);
    expect(useOperationsStore.getState().parallelism).toBe(1);
    store.setParallelism(12);
    expect(useOperationsStore.getState().parallelism).toBe(8);
    store.setParallelism(4);
    expect(useOperationsStore.getState().parallelism).toBe(4);
  });
});
