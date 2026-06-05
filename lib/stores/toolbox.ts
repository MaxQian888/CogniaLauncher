import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { ToolCategoryFilter } from '@/types/toolbox';
import type { ToolLifecyclePhase, ToolLifecycleSnapshot } from '@/types/tool-contract';
import type { ToolboxContinuationHint } from '@/types/toolbox-marketplace';

const MAX_RECENT_TOOLS = 10;
const TOOLBOX_STORE_VERSION = 6;

export const TOOLBOX_ASSISTANCE_PANEL_IDS = ['history', 'featured'] as const;
export type ToolboxAssistancePanelId = (typeof TOOLBOX_ASSISTANCE_PANEL_IDS)[number];

export interface ToolboxAssistancePanelPreference {
  collapsed: boolean;
  hidden: boolean;
}

export type ToolboxAssistancePanelsState = Record<
  ToolboxAssistancePanelId,
  ToolboxAssistancePanelPreference
>;

export interface RecentToolEntry {
  id: string;
  ts: number;
}

export type ToolboxChipFilter =
  | 'all'
  | 'new'
  | 'beta'
  | 'builtin'
  | 'plugin';

type ToolPreferencePrimitive = string | number | boolean | null;
export type ToolPreferenceRecord = Record<string, ToolPreferencePrimitive>;
type WidenPrimitive<T> = T extends string ? string : T extends number ? number : T extends boolean ? boolean : T;
export type ToolPreferenceShape<T extends ToolPreferenceRecord> = {
  [K in keyof T]: WidenPrimitive<T[K]>;
};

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

function createDefaultAssistancePanelsState(): ToolboxAssistancePanelsState {
  return {
    history: {
      collapsed: false,
      hidden: false,
    },
    featured: {
      collapsed: false,
      hidden: false,
    },
  };
}

export function sanitizeAssistancePanelsState(value: unknown): ToolboxAssistancePanelsState {
  const sanitized = createDefaultAssistancePanelsState();
  if (!isObjectRecord(value)) return sanitized;

  for (const panelId of TOOLBOX_ASSISTANCE_PANEL_IDS) {
    const rawPanel = value[panelId];
    if (!isObjectRecord(rawPanel)) continue;

    if (typeof rawPanel.collapsed === 'boolean') {
      sanitized[panelId].collapsed = rawPanel.collapsed;
    }
    if (typeof rawPanel.hidden === 'boolean') {
      sanitized[panelId].hidden = rawPanel.hidden;
    }
  }

  return sanitized;
}

interface ToolboxState {
  favorites: string[];
  recentTools: RecentToolEntry[];
  toolUseCounts: Record<string, number>;
  toolPreferences: Record<string, ToolPreferenceRecord>;
  assistancePanels: ToolboxAssistancePanelsState;
  viewMode: 'grid' | 'list';
  toolLifecycles: Record<string, ToolLifecycleSnapshot>;
  continuationHint: ToolboxContinuationHint | null;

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
  setAssistancePanelCollapsed: (panelId: ToolboxAssistancePanelId, collapsed: boolean) => void;
  hideAssistancePanel: (panelId: ToolboxAssistancePanelId) => void;
  restoreAssistancePanel: (panelId: ToolboxAssistancePanelId) => void;
  restoreAllAssistancePanels: () => void;

  enterSelection: () => void;
  exitSelection: () => void;
  toggleSelected: (toolId: string) => void;
  selectAll: (ids: string[]) => void;
  clearSelection: () => void;

  bulkSetFavorites: (toolIds: string[], favorited: boolean) => void;
  replaceFavorites: (next: string[]) => void;
  replaceRecentTools: (next: RecentToolEntry[]) => void;
  replaceToolPreferences: (next: Record<string, ToolPreferenceRecord>) => void;
  replaceAssistancePanels: (next: ToolboxAssistancePanelsState) => void;
}

export const useToolboxStore = create<ToolboxState>()(
  persist(
    (set, get) => ({
      favorites: [],
      recentTools: [],
      toolUseCounts: {},
      toolPreferences: {},
      assistancePanels: createDefaultAssistancePanelsState(),
      viewMode: 'grid',
      toolLifecycles: {},
      continuationHint: null,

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
      setAssistancePanelCollapsed: (panelId, collapsed) =>
        set((state) => ({
          assistancePanels: {
            ...state.assistancePanels,
            [panelId]: {
              ...state.assistancePanels[panelId],
              collapsed,
            },
          },
        })),
      hideAssistancePanel: (panelId) =>
        set((state) => ({
          assistancePanels: {
            ...state.assistancePanels,
            [panelId]: {
              ...state.assistancePanels[panelId],
              hidden: true,
            },
          },
        })),
      restoreAssistancePanel: (panelId) =>
        set((state) => ({
          assistancePanels: {
            ...state.assistancePanels,
            [panelId]: {
              ...state.assistancePanels[panelId],
              hidden: false,
            },
          },
        })),
      restoreAllAssistancePanels: () =>
        set((state) => ({
          assistancePanels: {
            history: {
              ...state.assistancePanels.history,
              hidden: false,
            },
            featured: {
              ...state.assistancePanels.featured,
              hidden: false,
            },
          },
        })),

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
      replaceFavorites: (next) => set({ favorites: sanitizeStringArray(next) }),
      replaceRecentTools: (next) => set({ recentTools: sanitizeRecentTools(next) }),
      replaceToolPreferences: (next) =>
        set({ toolPreferences: sanitizeToolPreferencesMap(next) }),
      replaceAssistancePanels: (next) =>
        set({ assistancePanels: sanitizeAssistancePanelsState(next) }),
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
          assistancePanels: sanitizeAssistancePanelsState(state.assistancePanels),
          viewMode: sanitizeViewMode(state.viewMode),
          toolLifecycles: {},
          continuationHint: state.continuationHint ?? null,
        } as ToolboxState;
      },
      partialize: (state) => ({
        favorites: state.favorites,
        recentTools: state.recentTools,
        toolUseCounts: state.toolUseCounts,
        toolPreferences: state.toolPreferences,
        assistancePanels: state.assistancePanels,
        viewMode: state.viewMode,
        continuationHint: state.continuationHint,
      }),
    },
  ),
);
