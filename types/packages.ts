import type {
  BatchResult,
  ConflictInfo,
  ConflictResolutionResult,
  ConflictResolutionStrategy,
  PackageComparison,
  PackageInfo,
  PackagePreflightSummary,
  PackageSummary,
  InstalledPackage,
  ProviderInfo,
  UpdateCheckProgress,
  UpdateInfo,
  SearchFacets,
  SearchSuggestion,
  ResolutionResult,
  VersionInfo,
  InstallHistoryEntry,
  InstallHistoryQuery,
  IgnoredUpdate,
  PackageInstallOptions,
  PackagePin,
  PinKind,
  UpdateCheckError,
  UpdateCheckCoverage,
  UpdateCheckProviderOutcome,
} from './tauri';

// ============================================================================
// Search Meta / Request (single source of truth — previously duplicated in
// lib/stores/packages.ts, package-operation-context.tsx and search-results-tab.tsx)
// ============================================================================

export interface PackageSearchMeta {
  total: number;
  page: number;
  pageSize: number;
  facets: SearchFacets;
}

export interface PackageSearchRequest {
  query: string;
  providers?: string[];
  installedOnly?: boolean;
  notInstalled?: boolean;
  hasUpdates?: boolean;
  license?: string[];
  minVersion?: string;
  maxVersion?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

// ============================================================================
// Packages Page UI State (view mode / density / chips / detail sheet)
// ============================================================================

export type PackagesViewMode = 'card' | 'table';
export type PackagesDensity = 'compact' | 'comfortable' | 'detailed';

export type ChipStatusKey =
  | 'installed'
  | 'not-installed'
  | 'has-updates'
  | 'deprecated'
  | 'yanked';

export type ChipCollectionKey = 'pinned' | 'bookmarked' | 'recently-installed';

export interface PackagesActiveChips {
  status: ChipStatusKey[];
  providers: string[];
  collections: ChipCollectionKey[];
  licenses: string[];
}

export interface PackagesDetailSheetState {
  open: boolean;
  packageName: string | null;
  provider: string | null;
  initialTab: 'overview' | 'versions' | 'dependencies' | 'history';
  widthPx: number;
}

// ============================================================================
// Export / Import data contracts (previously defined in use-package-export.ts)
// ============================================================================

export interface ExportedPackageList {
  version: string;
  exportedAt: string;
  packages: {
    name: string;
    version?: string;
    provider?: string;
  }[];
  bookmarks: string[];
}

export interface ImportPreviewEntry {
  id: string;
  name: string;
  version?: string;
  provider?: string;
  status: 'installable' | 'skipped' | 'invalid';
  reason?: string;
}

export interface ImportPreviewSummary {
  installable: ImportPreviewEntry[];
  skipped: ImportPreviewEntry[];
  invalid: ImportPreviewEntry[];
}

// ============================================================================
// Three-tier Pin UI contracts
// ============================================================================

/** Input for creating/replacing a pin via usePackagePins().setPin. */
export interface SetPinInput {
  /** "provider:package" or a bare package name (any provider). */
  name: string;
  kind: PinKind;
  /** Required when kind === "gating" (e.g. "1.2.*"). */
  gatedVersionPattern?: string;
  note?: string;
}

export interface PinDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageName: string;
  provider?: string | null;
  /** Existing pin values to prefill when editing. */
  initialKind?: PinKind;
  initialPattern?: string;
  initialNote?: string;
  onSubmit: (input: SetPinInput) => Promise<void> | void;
  onRemove?: () => Promise<void> | void;
}

export interface PinKindBadgeProps {
  kind: PinKind;
  gatedVersionPattern?: string | null;
  className?: string;
}

export interface IgnoredUpdatesSectionProps {
  ignoredUpdates: IgnoredUpdate[];
  onUnignore: (name: string, ignoredVersion?: string) => Promise<void> | void;
}

export interface RollbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageName: string;
  provider?: string;
  currentVersion?: string | null;
  onRollback: (
    name: string,
    version: string,
    provider?: string,
  ) => Promise<void> | void;
}

// ============================================================================
// Install Options UI contracts
// ============================================================================

export interface InstallOptionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  provider: string;
  packageName?: string;
}

export interface InstallOptionsFieldsProps {
  value: PackageInstallOptions;
  onChange: (value: PackageInstallOptions) => void;
  /** Whether to show the "overrides provider defaults" switch (package layer only). */
  showOverridesSwitch?: boolean;
}

// ============================================================================
// Hook option contracts
// ============================================================================

export interface CheckPackageUpdatesOptions {
  packages?: string[];
  providerId?: string;
  syncStore?: boolean;
  onProgress?: (progress: UpdateCheckProgress) => void;
}

export interface UsePackageSearchOptions {
  query: string;
  provider?: string;
  enabled?: boolean;
}

export interface UsePackageSuggestionsOptions {
  query: string;
  limit?: number;
  enabled?: boolean;
}

// ============================================================================
// Package Operation Panel (shared full/environment/provider modes)
// ============================================================================

export type PackageOperationMode = 'full' | 'environment' | 'provider';

export interface PackageOperationTabDefinition {
  id: string;
  label: string;
  content: React.ReactNode;
}

export type PackageOperationDefaultTab =
  | 'installed'
  | 'search'
  | 'updates'
  | 'dependencies'
  | 'history';

export interface PackageOperationFeatures {
  installed?: boolean;
  search?: boolean;
  updates?: boolean;
  dependencies?: boolean;
  history?: boolean;
  batch?: boolean;
  stats?: boolean;
  providerStatus?: boolean;
  exportImport?: boolean;
  bookmarks?: boolean;
  pinning?: boolean;
  installedFilter?: boolean;
}

export interface PackageOperationContextValue {
  mode: PackageOperationMode;
  features?: PackageOperationFeatures;
  providers: ProviderInfo[];
  installedPackages: InstalledPackage[];
  searchResults: PackageSummary[];
  availableUpdates?: UpdateInfo[];
  selectedPackages?: string[];
  installing?: string[];
  pinnedPackages?: string[];
  bookmarkedPackages?: string[];
  loading?: boolean;
  error?: string | null;
  searchMeta?: PackageSearchMeta | null;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  activeSearchRequest?: {
    query: string;
    providers?: string[];
    filterCount?: number;
    sortBy?: string;
  } | null;
  headerActions?: React.ReactNode;
  topContent?: React.ReactNode;
  bottomContent?: React.ReactNode;
  extraTabs?: PackageOperationTabDefinition[];
  tabContentOverrides?: Partial<Record<PackageOperationDefaultTab, React.ReactNode>>;
  preflightSummary?: PackagePreflightSummary | null;
  preflightPackages?: string[];
  isPreflightOpen?: boolean;
  onSearch: (
    query: string,
    options: {
      providers?: string[];
      installedOnly?: boolean;
      notInstalled?: boolean;
      hasUpdates?: boolean;
      license?: string[];
      minVersion?: string;
      maxVersion?: string;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
      limit?: number;
      offset?: number;
    },
  ) => void | Promise<void>;
  onSearchPageChange?: (page: number) => void | Promise<void>;
  onGetSuggestions: (query: string) => Promise<SearchSuggestion[]>;
  onInstall?: (name: string) => void | Promise<void>;
  onUninstall?: (name: string) => void | Promise<void>;
  onSelect?: (pkg: PackageSummary | InstalledPackage) => void;
  onResolveDependencies?: (
    pkg: PackageSummary | InstalledPackage,
    source: 'search' | 'installed',
  ) => void;
  onPin?: (name: string, version?: string, provider?: string) => void | Promise<void>;
  onUnpin?: (name: string, provider?: string) => void | Promise<void>;
  /** Invoked after the tiered pin dialog mutates the pin store so callers
   * can refresh pinned lists / update views. */
  onPinChanged?: () => void | Promise<void>;
  onRollback?: (name: string, version?: string, provider?: string) => void | Promise<void>;
  onBookmark?: (name: string, provider?: string) => void;
  onUpdateSelected?: (packageIds: string[]) => Promise<BatchResult>;
  onUpdateAll?: () => Promise<BatchResult>;
  onCheckUpdates?: () => Promise<void>;
  onBatchInstall?: (
    packages: string[],
    options?: {
      dryRun?: boolean;
      force?: boolean;
      parallel?: boolean;
      global?: boolean;
    },
  ) => Promise<BatchResult>;
  onBatchUninstall?: (
    packages: string[],
    force?: boolean,
  ) => Promise<BatchResult>;
  onBatchUpdate?: (packages?: string[]) => Promise<BatchResult>;
  onClearSelection?: () => void;
  onConfirmPreflight?: () => void;
  onDismissPreflight?: () => void;
}

// ============================================================================
// Batch Operations
// ============================================================================

export type OperationType = 'install' | 'uninstall' | 'update';

export interface BatchOperationsProps {
  selectedPackages: string[];
  allowedOperations?: OperationType[];
  onBatchInstall: (
    packages: string[],
    options?: {
      dryRun?: boolean;
      force?: boolean;
      parallel?: boolean;
      global?: boolean;
    },
  ) => Promise<BatchResult>;
  onBatchUninstall: (
    packages: string[],
    force?: boolean,
  ) => Promise<BatchResult>;
  onBatchUpdate: (packages?: string[]) => Promise<BatchResult>;
  /** When provided, the floating bar shows a batch-pin action (the parent
   * opens the tiered pin dialog for the whole selection). */
  onBatchPin?: (packages: string[]) => void;
  onClearSelection: () => void;
}

// ============================================================================
// Dependency Tree
// ============================================================================

export type DependencyLookupSource = 'installed' | 'search' | 'manual';

export interface DependencyLookupContext {
  packageName: string;
  providerId?: string | null;
  version?: string | null;
  source: 'installed' | 'search';
}

export interface DependencyResolveRequest {
  packageName: string;
  providerId?: string | null;
  version?: string | null;
  source: DependencyLookupSource;
}

export interface DependencyTreeProps {
  packageId?: string;
  selectedContext?: DependencyLookupContext | null;
  activeRequest?: DependencyResolveRequest | null;
  resolution?: ResolutionResult;
  error?: string | null;
  loading: boolean;
  onResolve: (request: DependencyResolveRequest) => Promise<ResolutionResult | null>;
  onResolveConflict?: (
    conflict: ConflictInfo,
    strategy: ConflictResolutionStrategy,
    manualVersion?: string,
  ) => Promise<ConflictResolutionResult | null>;
  onRetry?: () => Promise<void>;
}

// ============================================================================
// Export / Import
// ============================================================================

export interface ExportImportDialogProps {
  trigger?: React.ReactNode;
  onImport?: (data: ExportedPackageList) => Promise<void>;
}

// ============================================================================
// Installed Filter
// ============================================================================

export interface InstalledFilterState {
  query: string;
  provider: string | null;
}

export interface InstalledFilterBarProps {
  packages: InstalledPackage[];
  providers: ProviderInfo[];
  filter: InstalledFilterState;
  onFilterChange: (filter: InstalledFilterState) => void;
}

// ============================================================================
// Package Comparison
// ============================================================================

export interface ComparisonFeatureKey {
  nameKey: string;
  key: string;
  type: 'boolean' | 'string' | 'array' | 'size';
}

export interface PackageComparisonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageIds: string[];
  onCompare: (packageIds: string[]) => Promise<PackageComparison>;
}

// ============================================================================
// Package Details Dialog
// ============================================================================

export interface PackageDetailsDialogProps {
  pkg: PackageSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInstall: (name: string, version?: string) => Promise<void>;
  onRollback?: (name: string, version: string) => Promise<void>;
  onPin?: (name: string, version: string) => Promise<void>;
  fetchPackageInfo: (
    name: string,
    provider?: string,
  ) => Promise<PackageInfo | null>;
  isInstalled?: boolean;
  currentVersion?: string;
}

// ============================================================================
// Package List
// ============================================================================

export interface PackageListProps {
  packages: (PackageSummary | InstalledPackage)[];
  type: 'search' | 'installed';
  installing?: string[];
  pinnedPackages?: string[];
  bookmarkedPackages?: string[];
  resolvingDependencyKey?: string | null;
  onInstall?: (name: string) => void;
  onUninstall?: (name: string) => void;
  onSelect?: (pkg: PackageSummary | InstalledPackage) => void;
  onResolveDependencies?: (
    pkg: PackageSummary | InstalledPackage,
    source: 'search' | 'installed',
  ) => void;
  onPin?: (name: string, version?: string, provider?: string) => void;
  onUnpin?: (name: string, provider?: string) => void;
  onRollback?: (name: string, version?: string, provider?: string) => void;
  onBookmark?: (name: string, provider?: string) => void;
  /** Opens the per-package install options dialog (row context menu). */
  onOpenInstallOptions?: (name: string, provider?: string) => void;
  selectable?: boolean;
  showSelectAll?: boolean;
}

// ============================================================================
// Provider Status Badge
// ============================================================================

export interface ProviderStatusBadgeProps {
  providers: ProviderInfo[];
  onProviderToggle?: (providerId: string, enabled: boolean) => void;
  onRefresh?: () => void | Promise<void>;
}

// ============================================================================
// Search Bar
// ============================================================================

export interface SearchBarProps {
  providers: ProviderInfo[];
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onSearch: (
    query: string,
    options: {
      providers?: string[];
      installedOnly?: boolean;
      notInstalled?: boolean;
      hasUpdates?: boolean;
      license?: string[];
      minVersion?: string;
      maxVersion?: string;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
      limit?: number;
      offset?: number;
    },
  ) => void;
  onGetSuggestions: (query: string) => Promise<SearchSuggestion[]>;
  loading?: boolean;
}

// ============================================================================
// Stats Overview
// ============================================================================

export interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  subLabel?: string;
  variant?: 'default' | 'success' | 'warning' | 'info';
}

export interface StatsOverviewProps {
  installedPackages: InstalledPackage[];
  providers: ProviderInfo[];
  updates: UpdateInfo[];
  pinnedCount: number;
  bookmarkedCount: number;
  defaultExpanded?: boolean;
}

// ============================================================================
// Update Manager
// ============================================================================

/**
 * Extended UpdateInfo with UI-specific fields for the update manager.
 * Extends the base UpdateInfo from tauri with additional metadata.
 */
export interface PackageUpdateInfo extends UpdateInfo {
  package_id: string;
  is_pinned: boolean;
  is_breaking: boolean;
  change_type: 'major' | 'minor' | 'patch' | 'unknown';
  changelog_url?: string;
}

export interface UpdateManagerProps {
  updates: PackageUpdateInfo[];
  loading: boolean;
  onCheckUpdates: () => Promise<void>;
  onUpdateSelected: (packageIds: string[]) => Promise<BatchResult>;
  onUpdateAll: () => Promise<BatchResult>;
  onPinPackage: (
    packageId: string,
    options?: { version?: string; provider?: string },
  ) => Promise<void>;
  onUnpinPackage: (packageId: string) => Promise<void>;
}

// ============================================================================
// Detail: Package Detail Page
// ============================================================================

export interface PackageDetailPageProps {
  packageName: string;
  providerId?: string;
}

// ============================================================================
// Detail: Package Overview Card
// ============================================================================

export interface PackageOverviewCardProps {
  packageInfo: PackageInfo | null;
  installedPkg: InstalledPackage | null;
  isInstalled: boolean;
  isPinned: boolean;
  isBookmarked: boolean;
  isInstalling: boolean;
  hasUpdate: boolean;
  latestVersion: string | null;
  onInstall: (version?: string) => Promise<void>;
  onUninstall: () => Promise<void>;
  onPin: () => Promise<void>;
  onUnpin: () => Promise<void>;
  onBookmark: () => void;
  onRollback: (version: string) => Promise<void>;
  /** Opens the per-package install options dialog. */
  onOpenInstallOptions?: () => void;
}

// ============================================================================
// Detail: Package Version List
// ============================================================================

export interface PackageVersionListProps {
  versions: VersionInfo[];
  currentVersion: string | null;
  isInstalled: boolean;
  isInstalling: boolean;
  onInstall: (version: string) => Promise<void>;
  onRollback: (version: string) => Promise<void>;
}

// ============================================================================
// Detail: Package Dependency View
// ============================================================================

export interface PackageDependencyViewProps {
  resolution: ResolutionResult | null;
  loading: boolean;
  onResolve: () => Promise<void>;
}

// ============================================================================
// Detail: Package History List
// ============================================================================

export interface PackageHistoryListProps {
  history: InstallHistoryEntry[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

// ============================================================================
// Header: KPI Strip
// ============================================================================

export interface PackagesKpiStripProps {
  installedPackages: InstalledPackage[];
  updates: UpdateInfo[];
  providers: ProviderInfo[];
  pinnedCount: number;
  bookmarkedCount: number;
  className?: string;
  onJumpInstalled?: () => void;
  onJumpUpdates?: () => void;
  onJumpDeprecated?: () => void;
  onJumpRecent?: () => void;
}

// ============================================================================
// Header: Chip Filter Bar
// ============================================================================

export interface ChipFilterBarProps {
  installedPackages: InstalledPackage[];
  providers: ProviderInfo[];
  className?: string;
}

// ============================================================================
// Header: View Toolbar
// ============================================================================

export interface ViewToolbarProps {
  className?: string;
  onOpenKeyboardHelp?: () => void;
}

// ============================================================================
// Tab: Updates
// ============================================================================

export interface UpdatesTabProps {
  availableUpdates: UpdateInfo[];
  pinnedUpdates: UpdateInfo[];
  totalUpdates: number;
  isCheckingUpdates: boolean;
  updateCheckProgress: UpdateCheckProgress | null;
  updateCheckErrors: UpdateCheckError[];
  updateCheckCoverage: UpdateCheckCoverage | null;
  updateCheckProviderOutcomes: UpdateCheckProviderOutcome[] | null;
  lastUpdateCheck: number | null;
  installedPackagesCount: number;
  onCheckUpdates: () => void;
  onUpdatePackage: (name: string, version: string, provider?: string) => void;
  onUpdateAll: () => void;
  onPinPackage: (name: string, version?: string, provider?: string) => void;
  onUnpinPackage: (name: string, provider?: string) => void;
  /** Tiered pins for kind badges in the pinned section. */
  pins?: PackagePin[];
  /** Ignored-updates entries for the managed list. */
  ignoredUpdates?: IgnoredUpdate[];
  /** Ignore one version ("x.y.z") or the whole package ("*"). */
  onIgnoreUpdate?: (name: string, ignoredVersion: string, provider?: string) => void;
  onUnignoreUpdate?: (name: string, ignoredVersion?: string) => void;
}

// ============================================================================
// Tab: Installed
// ============================================================================

export interface InstalledTabProps {
  packages: InstalledPackage[];
  providers: ProviderInfo[];
  loading: boolean;
  pinnedPackages: string[];
  bookmarkedPackages: string[];
  resolvingDependencyKey: string | null;
  onUninstall: (name: string) => void;
  onSelect: (pkg: PackageSummary | InstalledPackage) => void;
  onResolveDependencies: (pkg: PackageSummary | InstalledPackage, source: 'installed' | 'search') => void;
  onPin: (name: string, version?: string, provider?: string) => void;
  onUnpin: (name: string, provider?: string) => void;
  onBookmark: (name: string, provider?: string) => void;
  /** Opens the per-package install options dialog (row context menu). */
  onOpenInstallOptions?: (name: string, provider?: string) => void;
}

// ============================================================================
// Tab: Search Results
// ============================================================================

export interface SearchResultsTabProps {
  searchResults: PackageSummary[];
  searchMeta: PackageSearchMeta | null;
  searchRequest: PackageSearchRequest | null;
  activeFilterCount: number;
  loading: boolean;
  installing: string[];
  resolvingDependencyKey: string | null;
  onInstall: (name: string) => void;
  onSelect: (pkg: PackageSummary | InstalledPackage) => void;
  onResolveDependencies: (pkg: PackageSummary | InstalledPackage, source: 'installed' | 'search') => void;
  onPageChange: (page: number) => void;
}

// ============================================================================
// Tab: History
// ============================================================================

export interface HistoryTabProps {
  providers: ProviderInfo[];
  loadHistory: (query: InstallHistoryQuery) => Promise<InstallHistoryEntry[]>;
  clearHistory: () => Promise<void>;
  onOpenDetail: (name: string, provider: string) => void;
}

// ============================================================================
// List: Virtualized Data Table
// ============================================================================

export type DataTableType = 'installed' | 'search';

export interface VirtualizedDataTableProps {
  packages: Array<InstalledPackage | PackageSummary>;
  type: DataTableType;
  installing?: string[];
  pinnedPackages?: string[];
  bookmarkedPackages?: string[];
  onInstall?: (name: string) => void;
  onUninstall?: (name: string) => void;
  onSelect?: (pkg: PackageSummary | InstalledPackage) => void;
  onPin?: (name: string, version?: string, provider?: string) => void;
  onUnpin?: (name: string, provider?: string) => void;
  onBookmark?: (name: string, provider?: string) => void;
  onResolveDependencies?: (
    pkg: PackageSummary | InstalledPackage,
    source: 'installed' | 'search',
  ) => void;
  selectable?: boolean;
}

// ============================================================================
// Batch Update Summary (winget-style categorized skip reporting)
// ============================================================================

export interface BatchUpdateSummary {
  updated: number;
  failed: number;
  alreadyInstalled: number;
  alreadyLatest: number;
  pinnedSoft: number;
  pinnedBlocked: number;
  pinnedGated: number;
  ignored: number;
  unknown: number;
  totalSkipped: number;
}

export interface BatchUpdateSummaryCardProps {
  summary: BatchUpdateSummary;
  onDismiss?: () => void;
}

// ============================================================================
// Manifest: Trust Dialog
// ============================================================================

export interface ManifestTrustDialogProps {
  /** The pending prompt; the dialog is open while this is non-null. */
  prompt: import('./manifest').ManifestTrustPrompt | null;
  /** Trust the listed hooks and re-run the interrupted operation. */
  onConfirm: (prompt: import('./manifest').ManifestTrustPrompt) => void;
  onCancel: () => void;
}

// ============================================================================
// Hook: Update Check (dashboard-facing wrapper around usePackageUpdates)
// ============================================================================

export interface UseUpdateCheckReturn {
  availableUpdates: UpdateInfo[];
  isCheckingUpdates: boolean;
  updateCheckProgress: UpdateCheckProgress | null;
  lastUpdateCheck: number | null;
  error: string | null;
  progressPercent: number;
  lastCheckFormatted: string | null;
  handleCheckUpdates: () => Promise<void>;
}

// ============================================================================
// Hook: Packages Keyboard Shortcuts
// ============================================================================

export interface PackagesShortcutCallbacks {
  onFocusSearch?: () => void;
  onInstall?: (pkg: PackageSummary | InstalledPackage) => void;
  onUninstall?: (pkg: PackageSummary | InstalledPackage) => void;
  onCheckUpdates?: () => void;
  onOpenKeyboardHelp?: () => void;
  visiblePackages: Array<InstalledPackage | PackageSummary>;
}
