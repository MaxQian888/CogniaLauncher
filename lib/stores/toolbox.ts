import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { ToolCategoryFilter } from '@/types/toolbox';
import type { ToolLifecyclePhase, ToolLifecycleSnapshot } from '@/types/tool-contract';
import type { ToolboxContinuationHint } from '@/types/toolbox-marketplace';
import type {
  PendingToolInput,
  RecentToolEntry,
  ToolboxChipFilter,
  ToolPreferenceRecord,
  ToolPreferenceShape,
} from '@/types/toolbox-runtime';

// Domain types now live in types/toolbox-runtime.ts; re-exported here so existing
// `@/lib/stores/toolbox` import sites keep working.
export type { RecentToolEntry, ToolboxChipFilter, ToolPreferenceRecord, ToolPreferenceShape };

const MAX_RECENT_TOOLS = 10;
const TOOLBOX_STORE_VERSION = 7;

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function sanitizeRecentTools(value: unknown): RecentToolEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: RecentToolEntry[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      if (seen.has(item)) continue;
      seen.add(item);
      out.push({ id: item, ts: 0 });
    } else if (isObjectRecord(item) && typeof item.id === 'string') {
      if (seen.has(item.id)) continue;
      const ts = typeof item.ts === 'number' && Number.isFinite(item.ts) && item.ts >= 0 ? item.ts : 0;
      seen.add(item.id);
      out.push({ id: item.id, ts });
    }
    if (out.length >= MAX_RECENT_TOOLS) break;
  }
  return out;
}

export function sanitizeToolUseCounts(value: unknown): Record<string, number> {
  if (!isObjectRecord(value)) return {};
  const result: Record<string, number> = {};
  for (const [key, count] of Object.entries(value)) {
    if (typeof count === 'number' && Number.isFinite(count) && count >= 0) {
      result[key] = count;
    }
  }
  return result;
}

export function sanitizeToolPreferenceRecord(value: unknown): ToolPreferenceRecord {
  if (!isObjectRecord(value)) return {};
  const result: ToolPreferenceRecord = {};
  for (const [key, item] of Object.entries(value)) {
    if (
      item === null ||
      typeof item === 'string' ||
      typeof item === 'number' ||
      typeof item === 'boolean'
    ) {
      result[key] = item;
    }
  }
  return result;
}

export function sanitizeToolPreferencesMap(value: unknown): Record<string, ToolPreferenceRecord> {
  if (!isObjectRecord(value)) return {};
  const result: Record<string, ToolPreferenceRecord> = {};
  for (const [toolId, preferences] of Object.entries(value)) {
    if (typeof toolId === 'string') {
      result[toolId] = sanitizeToolPreferenceRecord(preferences);
    }
  }
  return result;
}

export function sanitizeViewMode(value: unknown): 'grid' | 'list' {
  return value === 'list' ? 'list' : 'grid';
}

interface ToolboxState {
  favorites: string[];
  recentTools: RecentToolEntry[];
  toolUseCounts: Record<string, number>;
  toolPreferences: Record<string, ToolPreferenceRecord>;
  viewMode: 'grid' | 'list';
  toolLifecycles: Record<string, ToolLifecycleSnapshot>;
  continuationHint: ToolboxContinuationHint | null;
  /** Ephemeral (non-persisted) forwarded/deep-link input for a target tool. */
  pendingToolInput: PendingToolInput | null;
  /** Opt-in clipboard smart-detection (privacy default: OFF). */
  clipboardDetectionEnabled: boolean;
  /** One-time discovery hint for clipboard detection was dismissed. */
  clipboardHintDismissed: boolean;

  selectedCategory: ToolCategoryFilter;
  chipFilter: ToolboxChipFilter;
  searchQuery: string;
  activeToolId: string | null;
  hoveredToolId: string | null;

  isSelecting: boolean;
  selectedToolIds: string[];

  toggleFavorite: (toolId: string) => void;
  addRecent: (toolId: string) => void;
  clearRecentTools: () => void;
  clearFavorites: () => void;
  setViewMode: (mode: 'grid' | 'list') => void;
  setCategory: (cat: ToolCategoryFilter) => void;
  setChipFilter: (chip: ToolboxChipFilter) => void;
  setSearchQuery: (q: string) => void;
  setActiveToolId: (id: string | null) => void;
  setHoveredToolId: (id: string | null) => void;
  setToolPreferences: (toolId: string, patch: ToolPreferenceRecord) => void;
  getToolPreferences: <T extends ToolPreferenceRecord>(toolId: string, defaults: T) => ToolPreferenceShape<T>;
  setToolLifecycle: (toolId: string, phase: ToolLifecyclePhase, message?: string) => void;
  clearToolLifecycle: (toolId: string) => void;
  setContinuationHint: (hint: ToolboxContinuationHint) => void;
  clearContinuationHint: () => void;
  setPendingToolInput: (input: PendingToolInput) => void;
  /** Returns and clears the pending input iff it targets `targetToolId`. */
  consumePendingToolInput: (targetToolId: string) => PendingToolInput | null;
  setClipboardDetectionEnabled: (enabled: boolean) => void;
  dismissClipboardHint: () => void;

  enterSelection: () => void;
  exitSelection: () => void;
  toggleSelected: (toolId: string) => void;
  selectAll: (ids: string[]) => void;
  clearSelection: () => void;

  bulkSetFavorites: (toolIds: string[], favorited: boolean) => void;
  /** Move favorite `activeId` to the position of `overId` (drag reorder). */
  reorderFavorites: (activeId: string, overId: string) => void;
  replaceFavorites: (next: string[]) => void;
  replaceRecentTools: (next: RecentToolEntry[]) => void;
  replaceToolPreferences: (next: Record<string, ToolPreferenceRecord>) => void;
}

export const useToolboxStore = create<ToolboxState>()(
  persist(
    (set, get) => ({
      favorites: [],
      recentTools: [],
      toolUseCounts: {},
      toolPreferences: {},
      viewMode: 'grid',
      toolLifecycles: {},
      continuationHint: null,
      pendingToolInput: null,
      clipboardDetectionEnabled: false,
      clipboardHintDismissed: false,

      selectedCategory: 'all',
      chipFilter: 'all',
      searchQuery: '',
      activeToolId: null,
      hoveredToolId: null,

      isSelecting: false,
      selectedToolIds: [],

      toggleFavorite: (toolId) =>
        set((state) => ({
          favorites: state.favorites.includes(toolId)
            ? state.favorites.filter((id) => id !== toolId)
            : [...state.favorites, toolId],
        })),

      addRecent: (toolId) =>
        set((state) => {
          const filtered = state.recentTools.filter((entry) => entry.id !== toolId);
          const entry: RecentToolEntry = { id: toolId, ts: Date.now() };
          return {
            recentTools: [entry, ...filtered].slice(0, MAX_RECENT_TOOLS),
            toolUseCounts: { ...state.toolUseCounts, [toolId]: (state.toolUseCounts[toolId] ?? 0) + 1 },
          };
        }),

      clearRecentTools: () => set({ recentTools: [] }),
      clearFavorites: () => set({ favorites: [] }),

      setViewMode: (viewMode) => set({ viewMode }),
      setCategory: (selectedCategory) => set({ selectedCategory }),
      setChipFilter: (chipFilter) => set({ chipFilter }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setActiveToolId: (activeToolId) => set({ activeToolId }),
      setHoveredToolId: (hoveredToolId) => set({ hoveredToolId }),
      setToolPreferences: (toolId, patch) =>
        set((state) => {
          const nextPatch = sanitizeToolPreferenceRecord(patch);
          const existing = state.toolPreferences[toolId] ?? {};
          return {
            toolPreferences: {
              ...state.toolPreferences,
              [toolId]: {
                ...existing,
                ...nextPatch,
              },
            },
          };
        }),
      getToolPreferences: <T extends ToolPreferenceRecord>(toolId: string, defaults: T) => {
        const rawPreferences = get().toolPreferences[toolId] ?? {};
        const merged: ToolPreferenceRecord = { ...defaults };
        for (const [key, value] of Object.entries(rawPreferences)) {
          if (!(key in defaults)) continue;
          const expectedType = typeof defaults[key];
          const actualType = typeof value;
          if (value === null || expectedType === actualType) {
            merged[key] = value;
          }
        }
        return merged as ToolPreferenceShape<T>;
      },
      setToolLifecycle: (toolId, phase, message) =>
        set((state) => ({
          toolLifecycles: {
            ...state.toolLifecycles,
            [toolId]: {
              phase,
              updatedAt: Date.now(),
              ...(message ? { message } : {}),
            },
          },
        })),
      clearToolLifecycle: (toolId) =>
        set((state) => {
          if (!(toolId in state.toolLifecycles)) return state;
          const next = { ...state.toolLifecycles };
          delete next[toolId];
          return { toolLifecycles: next };
        }),
      setContinuationHint: (continuationHint) => set({ continuationHint }),
      clearContinuationHint: () => set({ continuationHint: null }),
      setClipboardDetectionEnabled: (clipboardDetectionEnabled) =>
        set({ clipboardDetectionEnabled }),
      dismissClipboardHint: () => set({ clipboardHintDismissed: true }),
      setPendingToolInput: (pendingToolInput) => set({ pendingToolInput }),
      consumePendingToolInput: (targetToolId) => {
        const pending = get().pendingToolInput;
        if (!pending || pending.targetToolId !== targetToolId) return null;
        set({ pendingToolInput: null });
        return pending;
      },

      enterSelection: () =>
        set({ isSelecting: true, selectedToolIds: [] }),
      exitSelection: () =>
        set({ isSelecting: false, selectedToolIds: [] }),
      toggleSelected: (toolId) =>
        set((state) => ({
          selectedToolIds: state.selectedToolIds.includes(toolId)
            ? state.selectedToolIds.filter((id) => id !== toolId)
            : [...state.selectedToolIds, toolId],
        })),
      selectAll: (ids) => set({ selectedToolIds: [...new Set(ids)] }),
      clearSelection: () => set({ selectedToolIds: [] }),

      bulkSetFavorites: (toolIds, favorited) =>
        set((state) => {
          const next = new Set(state.favorites);
          for (const id of toolIds) {
            if (favorited) {
              next.add(id);
            } else {
              next.delete(id);
            }
          }
          return { favorites: [...next] };
        }),
      reorderFavorites: (activeId, overId) =>
        set((state) => {
          const from = state.favorites.indexOf(activeId);
          const to = state.favorites.indexOf(overId);
          if (from === -1 || to === -1 || from === to) return state;
          const next = [...state.favorites];
          next.splice(to, 0, ...next.splice(from, 1));
          return { favorites: next };
        }),
      replaceFavorites: (next) => set({ favorites: sanitizeStringArray(next) }),
      replaceRecentTools: (next) => set({ recentTools: sanitizeRecentTools(next) }),
      replaceToolPreferences: (next) =>
        set({ toolPreferences: sanitizeToolPreferencesMap(next) }),
    }),
    {
      name: 'cognia-toolbox',
      storage: createJSONStorage(() => localStorage),
      version: TOOLBOX_STORE_VERSION,
      migrate: (persisted) => {
        const state = (persisted ?? {}) as Partial<ToolboxState> & {
          recentTools?: unknown;
        };
        return {
          favorites: sanitizeStringArray(state.favorites),
          recentTools: sanitizeRecentTools(state.recentTools),
          toolUseCounts: sanitizeToolUseCounts(state.toolUseCounts),
          toolPreferences: sanitizeToolPreferencesMap(state.toolPreferences),
          viewMode: sanitizeViewMode(state.viewMode),
          toolLifecycles: {},
          continuationHint: state.continuationHint ?? null,
          clipboardDetectionEnabled: state.clipboardDetectionEnabled === true,
          clipboardHintDismissed: state.clipboardHintDismissed === true,
        } as ToolboxState;
      },
      partialize: (state) => ({
        favorites: state.favorites,
        recentTools: state.recentTools,
        toolUseCounts: state.toolUseCounts,
        toolPreferences: state.toolPreferences,
        viewMode: state.viewMode,
        continuationHint: state.continuationHint,
        clipboardDetectionEnabled: state.clipboardDetectionEnabled,
        clipboardHintDismissed: state.clipboardHintDismissed,
      }),
    },
  ),
);
