import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolHistoryEntry } from '@/types/toolbox-runtime';

const TOOLBOX_HISTORY_STORE_VERSION = 1;

export type { ToolHistoryEntry };

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function truncate(value: string): { text: string; truncated: boolean } {
  if (value.length <= TOOLBOX_LIMITS.historyEntryChars) return { text: value, truncated: false };
  return { text: value.slice(0, TOOLBOX_LIMITS.historyEntryChars), truncated: true };
}

function makeEntryId(toolId: string, ts: number): string {
  return `${toolId}:${ts}:${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitizeHistoryEntries(value: unknown): ToolHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const out: ToolHistoryEntry[] = [];
  for (const item of value) {
    if (!isObjectRecord(item)) continue;
    if (
      typeof item.id !== 'string' ||
      typeof item.toolId !== 'string' ||
      typeof item.output !== 'string' ||
      typeof item.summary !== 'string'
    ) {
      continue;
    }
    const ts = typeof item.ts === 'number' && Number.isFinite(item.ts) && item.ts >= 0 ? item.ts : 0;
    const entry: ToolHistoryEntry = {
      id: item.id,
      toolId: item.toolId,
      ts,
      output: item.output,
      summary: item.summary,
    };
    if (typeof item.input === 'string') entry.input = item.input;
    if (item.truncated === true) entry.truncated = true;
    out.push(entry);
    if (out.length >= TOOLBOX_LIMITS.historyPerTool) break;
  }
  return out;
}

export function sanitizeHistoryMap(value: unknown): Record<string, ToolHistoryEntry[]> {
  if (!isObjectRecord(value)) return {};
  const result: Record<string, ToolHistoryEntry[]> = {};
  for (const [toolId, entries] of Object.entries(value)) {
    if (typeof toolId === 'string') {
      const sanitized = sanitizeHistoryEntries(entries);
      if (sanitized.length > 0) result[toolId] = sanitized;
    }
  }
  return result;
}

interface ToolHistoryInput {
  input?: string;
  output: string;
  summary: string;
}

interface ToolHistoryState {
  /** Newest-first list of entries per unified tool id. */
  byTool: Record<string, ToolHistoryEntry[]>;
  pushEntry: (toolId: string, entry: ToolHistoryInput) => void;
  clearTool: (toolId: string) => void;
  clearAll: () => void;
}

export const useToolHistoryStore = create<ToolHistoryState>()(
  persist(
    (set) => ({
      byTool: {},
      pushEntry: (toolId, entry) =>
        set((state) => {
          const ts = Date.now();
          const out = truncate(entry.output);
          const next: ToolHistoryEntry = {
            id: makeEntryId(toolId, ts),
            toolId,
            ts,
            output: out.text,
            summary: entry.summary,
          };
          if (entry.input !== undefined) {
            const inp = truncate(entry.input);
            next.input = inp.text;
            if (inp.truncated) next.truncated = true;
          }
          if (out.truncated) next.truncated = true;
          const existing = state.byTool[toolId] ?? [];
          return {
            byTool: {
              ...state.byTool,
              [toolId]: [next, ...existing].slice(0, TOOLBOX_LIMITS.historyPerTool),
            },
          };
        }),
      clearTool: (toolId) =>
        set((state) => {
          if (!(toolId in state.byTool)) return state;
          const next = { ...state.byTool };
          delete next[toolId];
          return { byTool: next };
        }),
      clearAll: () => set({ byTool: {} }),
    }),
    {
      name: 'cognia-toolbox-history',
      storage: createJSONStorage(() => localStorage),
      version: TOOLBOX_HISTORY_STORE_VERSION,
      migrate: (persisted) => {
        const state = (persisted ?? {}) as { byTool?: unknown };
        return { byTool: sanitizeHistoryMap(state.byTool) } as ToolHistoryState;
      },
      partialize: (state) => ({ byTool: state.byTool }),
    },
  ),
);
