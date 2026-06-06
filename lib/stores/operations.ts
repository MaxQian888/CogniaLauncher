import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  Operation,
  OperationProgressEvent,
} from '@/types/operations';
import { isTerminalOperationStatus } from '@/types/operations';

interface OperationsState {
  /** Full queue snapshot from the backend (pending + running + recent terminal). */
  operations: Operation[];
  /** Live per-operation provider progress, keyed by operation id. */
  progressMap: Record<string, OperationProgressEvent>;
  /** Queue parallelism mirror (persisted backend setting). */
  parallelism: number;
  /** Operation center sheet visibility. */
  isPanelOpen: boolean;

  setOperations: (operations: Operation[]) => void;
  updateOperationProgress: (event: OperationProgressEvent) => void;
  setParallelism: (value: number) => void;
  setPanelOpen: (open: boolean) => void;

  /** running + queued — drives the operation center badge. */
  getBadgeCount: () => number;
}

export const useOperationsStore = create<OperationsState>()(
  persist(
    (set, get) => ({
      operations: [],
      progressMap: {},
      parallelism: 1,
      isPanelOpen: false,

      setOperations: (operations) =>
        set((state) => {
          // Drop progress entries for operations that reached a terminal
          // state or left the queue.
          const liveIds = new Set(
            operations
              .filter((op) => !isTerminalOperationStatus(op.status))
              .map((op) => op.id),
          );
          const progressMap = Object.fromEntries(
            Object.entries(state.progressMap).filter(([id]) => liveIds.has(id)),
          );
          return { operations, progressMap };
        }),

      updateOperationProgress: (event) =>
        set((state) => ({
          progressMap: { ...state.progressMap, [event.operationId]: event },
        })),

      setParallelism: (value) =>
        set({ parallelism: Math.min(8, Math.max(1, Math.round(value))) }),

      setPanelOpen: (open) => set({ isPanelOpen: open }),

      getBadgeCount: () =>
        get().operations.filter((op) => !isTerminalOperationStatus(op.status))
          .length,
    }),
    {
      name: 'cognia-operations',
      version: 1,
      partialize: (state) => ({
        parallelism: state.parallelism,
      }),
    },
  ),
);
