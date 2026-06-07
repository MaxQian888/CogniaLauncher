import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  normalizeBookmarkedPackages,
  togglePackageBookmark,
} from '../packages';
import type {
  ConflictInfo,
  PackageSummary,
  PackageInfo,
  InstalledPackage,
  ProviderInfo,
  UpdateInfo,
  UpdateCheckProgress,
  UpdateCheckError,
  UpdateCheckProviderOutcome,
  UpdateCheckCoverage,
} from '../tauri';
import type {
  BatchUpdateSummary,
  ChipCollectionKey,
  ChipStatusKey,
  PackageSearchMeta,
  PackagesActiveChips,
  PackagesDensity,
  PackagesDetailSheetState,
  PackagesViewMode,
} from '@/types/packages';

interface PackageState {
  // === Data State ===
  searchResults: PackageSummary[];
  installedPackages: InstalledPackage[];
  selectedPackage: PackageInfo | null;
  providers: ProviderInfo[];
  searchQuery: string;
  selectedProvider: string | null;
  loading: boolean;
  installing: string[];
  error: string | null;
  availableUpdates: UpdateInfo[];
  pinnedPackages: string[];
  selectedPackages: string[];
  searchMeta: PackageSearchMeta | null;
  bookmarkedPackages: string[];
  updateCheckProgress: UpdateCheckProgress | null;
  updateCheckErrors: UpdateCheckError[];
  updateCheckProviderOutcomes: UpdateCheckProviderOutcome[];
  updateCheckCoverage: UpdateCheckCoverage | null;
  isCheckingUpdates: boolean;
  lastUpdateCheck: number | null;
  /** Categorized result of the most recent batch update (winget model). */
  lastBatchUpdateSummary: BatchUpdateSummary | null;
  /** Progress of download-delegated installs, keyed by "provider:name". */
  packageDownloadProgress: Record<string, import('@/types/tauri').PackageDownloadProgressEvent>;
  lastScanTimestamp: number | null;
  pendingConflicts: ConflictInfo[];
  resolvedVersions: Record<string, string>;

  // === UI State (v5) ===
  viewMode: PackagesViewMode;
  density: PackagesDensity;
  activeChips: PackagesActiveChips;
  detailSheet: PackagesDetailSheetState;
  focusedRowKey: string | null;

  // === Data Actions ===
  setSearchResults: (results: PackageSummary[]) => void;
  setInstalledPackages: (packages: InstalledPackage[]) => void;
  setSelectedPackage: (pkg: PackageInfo | null) => void;
  setProviders: (providers: ProviderInfo[]) => void;
  setSearchQuery: (query: string) => void;
  setSelectedProvider: (provider: string | null) => void;
  setLoading: (loading: boolean) => void;
  addInstalling: (name: string) => void;
  removeInstalling: (name: string) => void;
  setError: (error: string | null) => void;
  setAvailableUpdates: (updates: UpdateInfo[]) => void;
  setPinnedPackages: (names: string[]) => void;
  addPinnedPackage: (name: string) => void;
  removePinnedPackage: (name: string) => void;
  togglePackageSelection: (name: string) => void;
  clearPackageSelection: () => void;
  selectAllPackages: (names: string[]) => void;
  setSearchMeta: (meta: PackageSearchMeta | null) => void;
  toggleBookmark: (name: string, provider?: string | null) => void;
  restoreBookmarks: (
    bookmarks: string[],
    packageContexts?: Array<{ name: string; provider?: string | null }>,
  ) => void;
  setUpdateCheckProgress: (progress: UpdateCheckProgress | null) => void;
  setUpdateCheckErrors: (errors: UpdateCheckError[]) => void;
  setUpdateCheckProviderOutcomes: (outcomes: UpdateCheckProviderOutcome[]) => void;
  setUpdateCheckCoverage: (coverage: UpdateCheckCoverage | null) => void;
  setIsCheckingUpdates: (checking: boolean) => void;
  setLastUpdateCheck: (timestamp: number | null) => void;
  setLastBatchUpdateSummary: (summary: BatchUpdateSummary | null) => void;
  setPackageDownloadProgress: (
    key: string,
    progress: import('@/types/tauri').PackageDownloadProgressEvent | null,
  ) => void;
  setLastScanTimestamp: (timestamp: number | null) => void;
  setPendingConflicts: (conflicts: ConflictInfo[]) => void;
  clearPendingConflicts: () => void;
  setResolvedVersion: (packageName: string, version: string) => void;
  clearResolvedVersion: (packageName: string) => void;
  isScanFresh: () => boolean;

  // === UI Actions (v5) ===
  setViewMode: (mode: PackagesViewMode) => void;
  toggleViewMode: () => void;
  setDensity: (density: PackagesDensity) => void;
  cycleDensity: () => void;
  toggleStatusChip: (chip: ChipStatusKey) => void;
  toggleProviderChip: (provider: string) => void;
  toggleCollectionChip: (chip: ChipCollectionKey) => void;
  toggleLicenseChip: (license: string) => void;
  clearChips: () => void;
  openDetailSheet: (params: {
    packageName: string;
    provider?: string | null;
    initialTab?: PackagesDetailSheetState['initialTab'];
  }) => void;
  closeDetailSheet: () => void;
  setDetailSheetTab: (tab: PackagesDetailSheetState['initialTab']) => void;
  setDetailSheetWidth: (widthPx: number) => void;
  setFocusedRowKey: (key: string | null) => void;
}

const DEFAULT_ACTIVE_CHIPS: PackagesActiveChips = {
  status: [],
  providers: [],
  collections: [],
  licenses: [],
};

const DEFAULT_DETAIL_SHEET: PackagesDetailSheetState = {
  open: false,
  packageName: null,
  provider: null,
  initialTab: 'overview',
  widthPx: 480,
};

const DENSITY_CYCLE: PackagesDensity[] = ['compact', 'comfortable', 'detailed'];

function toggleInArray<T>(arr: T[], value: T): T[] {
  return arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
}

function normalizeChips(value: unknown): PackagesActiveChips {
  if (!value || typeof value !== 'object') return DEFAULT_ACTIVE_CHIPS;
  const v = value as Partial<PackagesActiveChips>;
  return {
    status: Array.isArray(v.status) ? (v.status as ChipStatusKey[]) : [],
    providers: Array.isArray(v.providers) ? v.providers : [],
    collections: Array.isArray(v.collections) ? (v.collections as ChipCollectionKey[]) : [],
    licenses: Array.isArray(v.licenses) ? v.licenses : [],
  };
}

function normalizeDetailSheet(value: unknown): PackagesDetailSheetState {
  if (!value || typeof value !== 'object') return DEFAULT_DETAIL_SHEET;
  const v = value as Partial<PackagesDetailSheetState>;
  const width = typeof v.widthPx === 'number' && v.widthPx >= 360 && v.widthPx <= 720
    ? v.widthPx
    : 480;
  return {
    open: false,
    packageName: null,
    provider: null,
    initialTab: v.initialTab === 'versions' || v.initialTab === 'dependencies' || v.initialTab === 'history'
      ? v.initialTab
      : 'overview',
    widthPx: width,
  };
}

export const usePackageStore = create<PackageState>()(
  persist(
    (set, get) => ({
      searchResults: [],
      installedPackages: [],
      selectedPackage: null,
      providers: [],
      searchQuery: '',
      selectedProvider: null,
      loading: false,
      installing: [],
      error: null,
      availableUpdates: [],
      pinnedPackages: [],
      selectedPackages: [],
      searchMeta: null,
      bookmarkedPackages: [],
      updateCheckProgress: null,
      updateCheckErrors: [],
      updateCheckProviderOutcomes: [],
      updateCheckCoverage: null,
      isCheckingUpdates: false,
      lastUpdateCheck: null,
      lastBatchUpdateSummary: null,
      packageDownloadProgress: {},
      lastScanTimestamp: null,
      pendingConflicts: [],
      resolvedVersions: {},

      viewMode: 'card',
      density: 'compact',
      activeChips: DEFAULT_ACTIVE_CHIPS,
      detailSheet: DEFAULT_DETAIL_SHEET,
      focusedRowKey: null,

      setSearchResults: (searchResults) => set({ searchResults }),
      setInstalledPackages: (installedPackages) => set((state) => ({
        installedPackages,
        bookmarkedPackages: normalizeBookmarkedPackages(
          state.bookmarkedPackages,
          installedPackages,
        ),
      })),
      setSelectedPackage: (selectedPackage) => set({ selectedPackage }),
      setProviders: (providers) => set({ providers }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setSelectedProvider: (selectedProvider) => set({ selectedProvider }),
      setLoading: (loading) => set({ loading }),
      addInstalling: (name) => set((state) => ({ installing: [...state.installing, name] })),
      removeInstalling: (name) => set((state) => ({ installing: state.installing.filter((n) => n !== name) })),
      setError: (error) => set({ error }),
      setAvailableUpdates: (availableUpdates) => set({ availableUpdates }),
      setPinnedPackages: (pinnedPackages) => set({ pinnedPackages }),
      addPinnedPackage: (name) => set((state) => ({
        pinnedPackages: state.pinnedPackages.includes(name)
          ? state.pinnedPackages
          : [...state.pinnedPackages, name]
      })),
      removePinnedPackage: (name) => set((state) => ({
        pinnedPackages: state.pinnedPackages.filter((n) => n !== name)
      })),
      togglePackageSelection: (name) => set((state) => ({
        selectedPackages: state.selectedPackages.includes(name)
          ? state.selectedPackages.filter((n) => n !== name)
          : [...state.selectedPackages, name]
      })),
      clearPackageSelection: () => set({ selectedPackages: [] }),
      selectAllPackages: (names) => set({ selectedPackages: names }),
      setSearchMeta: (searchMeta) => set({ searchMeta }),
      toggleBookmark: (name, provider) => set((state) => ({
        bookmarkedPackages: togglePackageBookmark(
          state.bookmarkedPackages,
          name,
          provider,
        ),
      })),
      restoreBookmarks: (bookmarks, packageContexts = []) => set((state) => ({
        bookmarkedPackages: normalizeBookmarkedPackages(
          [...state.bookmarkedPackages, ...bookmarks],
          [...state.installedPackages, ...packageContexts],
          { expandLegacyMatches: true },
        ),
      })),
      setUpdateCheckProgress: (updateCheckProgress) => set({ updateCheckProgress }),
      setUpdateCheckErrors: (updateCheckErrors) => set({ updateCheckErrors }),
      setUpdateCheckProviderOutcomes: (updateCheckProviderOutcomes) => set({ updateCheckProviderOutcomes }),
      setUpdateCheckCoverage: (updateCheckCoverage) => set({ updateCheckCoverage }),
      setIsCheckingUpdates: (isCheckingUpdates) => set({ isCheckingUpdates }),
      setLastUpdateCheck: (lastUpdateCheck) => set({ lastUpdateCheck }),
      setLastBatchUpdateSummary: (lastBatchUpdateSummary) => set({ lastBatchUpdateSummary }),
      setPackageDownloadProgress: (key, progress) => set((state) => {
        const next = { ...state.packageDownloadProgress };
        if (progress === null) {
          delete next[key];
        } else {
          next[key] = progress;
        }
        return { packageDownloadProgress: next };
      }),
      setLastScanTimestamp: (lastScanTimestamp) => set({ lastScanTimestamp }),
      setPendingConflicts: (pendingConflicts) => set({ pendingConflicts }),
      clearPendingConflicts: () => set({ pendingConflicts: [] }),
      setResolvedVersion: (packageName, version) => set((state) => ({
        resolvedVersions: {
          ...state.resolvedVersions,
          [packageName]: version,
        },
      })),
      clearResolvedVersion: (packageName) => set((state) => {
        const next = { ...state.resolvedVersions };
        delete next[packageName];
        return { resolvedVersions: next };
      }),
      isScanFresh: () => {
        const ts = get().lastScanTimestamp;
        if (!ts) return false;
        return Date.now() - ts < 5 * 60 * 1000;
      },

      // === UI Actions ===
      setViewMode: (viewMode) => set({ viewMode }),
      toggleViewMode: () => set((state) => ({
        viewMode: state.viewMode === 'card' ? 'table' : 'card',
      })),
      setDensity: (density) => set({ density }),
      cycleDensity: () => set((state) => {
        const idx = DENSITY_CYCLE.indexOf(state.density);
        const next = DENSITY_CYCLE[(idx + 1) % DENSITY_CYCLE.length];
        return { density: next };
      }),
      toggleStatusChip: (chip) => set((state) => ({
        activeChips: { ...state.activeChips, status: toggleInArray(state.activeChips.status, chip) },
      })),
      toggleProviderChip: (provider) => set((state) => ({
        activeChips: { ...state.activeChips, providers: toggleInArray(state.activeChips.providers, provider) },
      })),
      toggleCollectionChip: (chip) => set((state) => ({
        activeChips: { ...state.activeChips, collections: toggleInArray(state.activeChips.collections, chip) },
      })),
      toggleLicenseChip: (license) => set((state) => ({
        activeChips: { ...state.activeChips, licenses: toggleInArray(state.activeChips.licenses, license) },
      })),
      clearChips: () => set({ activeChips: DEFAULT_ACTIVE_CHIPS }),
      openDetailSheet: ({ packageName, provider, initialTab }) => set((state) => ({
        detailSheet: {
          ...state.detailSheet,
          open: true,
          packageName,
          provider: provider ?? null,
          initialTab: initialTab ?? 'overview',
        },
      })),
      closeDetailSheet: () => set((state) => ({
        detailSheet: { ...state.detailSheet, open: false },
      })),
      setDetailSheetTab: (tab) => set((state) => ({
        detailSheet: { ...state.detailSheet, initialTab: tab },
      })),
      setDetailSheetWidth: (widthPx) => set((state) => ({
        detailSheet: {
          ...state.detailSheet,
          widthPx: Math.max(360, Math.min(720, widthPx)),
        },
      })),
      setFocusedRowKey: (focusedRowKey) => set({ focusedRowKey }),
    }),
    {
      name: 'cognia-packages',
      version: 5,
      migrate: (persisted, fromVersion) => {
        const state = (persisted ?? {}) as Partial<PackageState> & Record<string, unknown>;
        const installedPackages = Array.isArray(state.installedPackages)
          ? state.installedPackages
          : [];
        const bookmarkedPackages = Array.isArray(state.bookmarkedPackages)
          ? state.bookmarkedPackages
          : [];

        const base = {
          selectedProvider: typeof state.selectedProvider === 'string' ? state.selectedProvider : null,
          searchQuery: typeof state.searchQuery === 'string' ? state.searchQuery : '',
          bookmarkedPackages: normalizeBookmarkedPackages(
            bookmarkedPackages,
            installedPackages,
          ),
          installedPackages,
          lastScanTimestamp: typeof state.lastScanTimestamp === 'number' ? state.lastScanTimestamp : null,
          pendingConflicts: Array.isArray(state.pendingConflicts) ? state.pendingConflicts : [],
          resolvedVersions:
            state.resolvedVersions && typeof state.resolvedVersions === 'object'
              ? (state.resolvedVersions as Record<string, string>)
              : {},
        };

        if (fromVersion >= 5) {
          return {
            ...base,
            viewMode: state.viewMode === 'table' ? 'table' : 'card',
            density:
              state.density === 'compact' || state.density === 'comfortable' || state.density === 'detailed'
                ? state.density
                : 'compact',
            activeChips: normalizeChips(state.activeChips),
            detailSheet: normalizeDetailSheet(state.detailSheet),
          };
        }

        return {
          ...base,
          viewMode: 'card',
          density: 'compact',
          activeChips: DEFAULT_ACTIVE_CHIPS,
          detailSheet: DEFAULT_DETAIL_SHEET,
        };
      },
      partialize: (state) => ({
        selectedProvider: state.selectedProvider,
        searchQuery: state.searchQuery,
        bookmarkedPackages: state.bookmarkedPackages,
        installedPackages: state.installedPackages,
        lastScanTimestamp: state.lastScanTimestamp,
        pendingConflicts: state.pendingConflicts,
        resolvedVersions: state.resolvedVersions,
        viewMode: state.viewMode,
        density: state.density,
        activeChips: state.activeChips,
        detailSheet: {
          open: false,
          packageName: null,
          provider: null,
          initialTab: state.detailSheet.initialTab,
          widthPx: state.detailSheet.widthPx,
        },
      }),
    }
  )
);
