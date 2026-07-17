import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { PackageConflictsSettings } from '@/types/dashboard';

export type WidgetSize = 'sm' | 'md' | 'lg' | 'full';

export type DashboardDataSource =
  | 'activity'
  | 'downloads'
  | 'environments'
  | 'envvar'
  | 'git'
  | 'health'
  | 'log'
  | 'packages'
  | 'settings'
  | 'system'
  | 'terminal'
  | 'toolbox';

export type WidgetRange = '7d' | '30d';
export type WorkspaceTrendMetric = 'installations' | 'downloads' | 'updates';
export type ProviderHealthGroupBy = 'provider' | 'environment';
export type DashboardVisualRange = WidgetRange;
export type WorkspaceTrendViewMode = 'single' | 'comparison';
export type ProviderHealthMatrixViewMode = 'status-list' | 'heatmap';
export type ActivityTimelineViewMode = 'distribution' | 'intensity';

export interface DashboardVisualContext {
  range: DashboardVisualRange;
}

export type DashboardPresentationDensity = 'comfortable' | 'compact' | 'spacious';
export type DashboardPresentationEmphasis = 'balanced' | 'strong';

export interface DashboardPresentation {
  density: DashboardPresentationDensity;
  emphasis: DashboardPresentationEmphasis;
  followGlobalDensity?: boolean;
}

export type EditDrawerTab = 'library' | 'visibility' | 'order';
export type WidgetLibraryFilter = 'all' | WidgetDefinition['category'];

export type DashboardStylePresetId = 'balanced-workbench' | 'focus-flow' | 'analytics-deck';
export type DashboardStyleSelectionId = DashboardStylePresetId | 'custom';

export interface DashboardStylePreset {
  id: DashboardStylePresetId;
  titleKey: string;
  descriptionKey: string;
  widgets: WidgetConfig[];
  visualContext: DashboardVisualContext;
  presentation: DashboardPresentation;
}

export interface AttentionCenterSettings {
  maxItems: 3 | 5;
}

export interface WorkspaceTrendsSettings {
  range: WidgetRange;
  metric: WorkspaceTrendMetric;
  viewMode: WorkspaceTrendViewMode;
  useSharedRange: boolean;
}

export interface ProviderHealthMatrixSettings {
  groupBy: ProviderHealthGroupBy;
  showHealthy: boolean;
  viewMode: ProviderHealthMatrixViewMode;
}

export interface ActivityTimelineSettings {
  range: WidgetRange;
  viewMode: ActivityTimelineViewMode;
  useSharedRange: boolean;
}

export interface RecentActivityFeedSettings {
  limit: 5 | 10;
  useSharedRange: boolean;
}

export type GitPathDisplayMode = 'full' | 'basename' | 'tilde';

export interface GitQuickAccessSettings {
  showPinned: boolean;
  recentLimit: 3 | 5 | 10;
  pathDisplayMode: GitPathDisplayMode;
}

export interface DownloadLiveSettings {
  windowSeconds: 60 | 300;
  showFailedOnly: boolean;
  taskRowLimit: 3 | 5;
}

export type LogAlertsMinLevel = 'warn' | 'error';

export interface LogAlertsSettings {
  itemLimit: 5 | 10;
  minLevel: LogAlertsMinLevel;
  maskPaths: boolean;
}

export interface SystemMonitorSettings {
  sampleIntervalMs: 1000 | 2000 | 5000;
  historyPoints: 30 | 60;
  showNetwork: boolean;
}

export type TerminalLauncherSortBy = 'default-first' | 'recent' | 'alphabetical';

export interface TerminalLauncherSettings {
  showRecent: boolean;
  buttonCount: 3 | 4 | 6;
  sortBy: TerminalLauncherSortBy;
}

export interface ChangelogWhatsNewSettings {
  autoHideAfterSeen: boolean;
  showHeroImage: boolean;
  collapseFixes: boolean;
}

export interface WidgetSettingsMap {
  'attention-center': AttentionCenterSettings;
  'workspace-trends': WorkspaceTrendsSettings;
  'provider-health-matrix': ProviderHealthMatrixSettings;
  'activity-timeline': ActivityTimelineSettings;
  'recent-activity-feed': RecentActivityFeedSettings;
  'git-quick-access': GitQuickAccessSettings;
  'download-live': DownloadLiveSettings;
  'log-alerts': LogAlertsSettings;
  'package-conflicts': PackageConflictsSettings;
  'system-monitor': SystemMonitorSettings;
  'terminal-launcher': TerminalLauncherSettings;
  'changelog-whats-new': ChangelogWhatsNewSettings;
}

export type WidgetSettings = WidgetSettingsMap[keyof WidgetSettingsMap];

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  visible: boolean;
  settings?: WidgetSettings;
}

export type WidgetType =
  | 'stats-overview'
  | 'environment-chart'
  | 'package-chart'
  | 'cache-usage'
  | 'activity-timeline'
  | 'system-info'
  | 'download-stats'
  | 'quick-search'
  | 'environment-list'
  | 'package-list'
  | 'quick-actions'
  | 'wsl-status'
  | 'envvar-status'
  | 'health-check'
  | 'updates-available'
  | 'welcome'
  | 'toolbox-favorites'
  | 'attention-center'
  | 'workspace-trends'
  | 'provider-health-matrix'
  | 'recent-activity-feed'
  | 'git-quick-access'
  | 'projects'
  | 'download-live'
  | 'log-alerts'
  | 'package-conflicts'
  | 'system-monitor'
  | 'terminal-launcher'
  | 'changelog-whats-new';

interface WidgetPolicy {
  allowMultiple: boolean;
  required: boolean;
  defaultVisible: boolean;
  maxInstances?: number;
}

interface WidgetAnalyticsDefinition {
  supportsSharedRange: boolean;
  supportedModes: string[];
  defaultMode: string;
}

export interface WidgetDefinition extends WidgetPolicy {
  type: WidgetType;
  titleKey: string;
  descriptionKey: string;
  icon: string;
  defaultSize: WidgetSize;
  minSize: WidgetSize;
  category: 'overview' | 'charts' | 'lists' | 'tools';
  dataSources: DashboardDataSource[];
  defaultSettings?: WidgetSettings;
  analytics?: WidgetAnalyticsDefinition;
}

const SINGLE_INSTANCE_POLICY: WidgetPolicy = {
  allowMultiple: false,
  required: false,
  defaultVisible: true,
  maxInstances: 1,
};

const MULTI_INSTANCE_POLICY: WidgetPolicy = {
  allowMultiple: true,
  required: false,
  defaultVisible: true,
};

export const WIDGET_DEFINITIONS: Record<WidgetType, WidgetDefinition> = {
  'stats-overview': {
    type: 'stats-overview',
    titleKey: 'dashboard.widgets.statsOverview',
    descriptionKey: 'dashboard.widgets.statsOverviewDesc',
    icon: 'BarChart3',
    defaultSize: 'full',
    minSize: 'full',
    category: 'overview',
    dataSources: ['environments', 'packages', 'settings'],
    ...SINGLE_INSTANCE_POLICY,
  },
  'environment-chart': {
    type: 'environment-chart',
    titleKey: 'dashboard.widgets.environmentChart',
    descriptionKey: 'dashboard.widgets.environmentChartDesc',
    icon: 'PieChart',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'charts',
    dataSources: ['environments'],
    ...MULTI_INSTANCE_POLICY,
  },
  'package-chart': {
    type: 'package-chart',
    titleKey: 'dashboard.widgets.packageChart',
    descriptionKey: 'dashboard.widgets.packageChartDesc',
    icon: 'BarChart',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'charts',
    dataSources: ['packages'],
    ...MULTI_INSTANCE_POLICY,
  },
  'cache-usage': {
    type: 'cache-usage',
    titleKey: 'dashboard.widgets.cacheUsage',
    descriptionKey: 'dashboard.widgets.cacheUsageDesc',
    icon: 'HardDrive',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'charts',
    dataSources: ['settings'],
    ...MULTI_INSTANCE_POLICY,
  },
  'activity-timeline': {
    type: 'activity-timeline',
    titleKey: 'dashboard.widgets.distributionOverview',
    descriptionKey: 'dashboard.widgets.distributionOverviewDesc',
    icon: 'Activity',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'charts',
    dataSources: ['activity', 'environments', 'packages'],
    defaultSettings: {
      range: '7d',
      viewMode: 'distribution',
      useSharedRange: true,
    },
    analytics: {
      supportsSharedRange: true,
      supportedModes: ['distribution', 'intensity'],
      defaultMode: 'distribution',
    },
    ...MULTI_INSTANCE_POLICY,
  },
  'system-info': {
    type: 'system-info',
    titleKey: 'dashboard.widgets.systemInfo',
    descriptionKey: 'dashboard.widgets.systemInfoDesc',
    icon: 'Monitor',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['settings'],
    ...SINGLE_INSTANCE_POLICY,
  },
  'download-stats': {
    type: 'download-stats',
    titleKey: 'dashboard.widgets.downloadStats',
    descriptionKey: 'dashboard.widgets.downloadStatsDesc',
    icon: 'Download',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'charts',
    dataSources: ['downloads'],
    ...MULTI_INSTANCE_POLICY,
  },
  'quick-search': {
    type: 'quick-search',
    titleKey: 'dashboard.widgets.quickSearch',
    descriptionKey: 'dashboard.widgets.quickSearchDesc',
    icon: 'Search',
    defaultSize: 'lg',
    minSize: 'lg',
    category: 'tools',
    dataSources: ['environments', 'packages', 'toolbox'],
    ...SINGLE_INSTANCE_POLICY,
  },
  'environment-list': {
    type: 'environment-list',
    titleKey: 'dashboard.widgets.environmentList',
    descriptionKey: 'dashboard.widgets.environmentListDesc',
    icon: 'Layers',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'lists',
    dataSources: ['environments'],
    ...MULTI_INSTANCE_POLICY,
  },
  'package-list': {
    type: 'package-list',
    titleKey: 'dashboard.widgets.packageList',
    descriptionKey: 'dashboard.widgets.packageListDesc',
    icon: 'Package',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'lists',
    dataSources: ['packages'],
    ...MULTI_INSTANCE_POLICY,
  },
  'quick-actions': {
    type: 'quick-actions',
    titleKey: 'dashboard.widgets.quickActions',
    descriptionKey: 'dashboard.widgets.quickActionsDesc',
    icon: 'Zap',
    defaultSize: 'lg',
    minSize: 'lg',
    category: 'tools',
    dataSources: [],
    ...MULTI_INSTANCE_POLICY,
  },
  'wsl-status': {
    type: 'wsl-status',
    titleKey: 'dashboard.widgets.wslStatus',
    descriptionKey: 'dashboard.widgets.wslStatusDesc',
    icon: 'Terminal',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['settings'],
    ...SINGLE_INSTANCE_POLICY,
  },
  'envvar-status': {
    type: 'envvar-status',
    titleKey: 'dashboard.widgets.envvarStatus',
    descriptionKey: 'dashboard.widgets.envvarStatusDesc',
    icon: 'Variable',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['envvar'],
    ...SINGLE_INSTANCE_POLICY,
  },
  'health-check': {
    type: 'health-check',
    titleKey: 'dashboard.widgets.healthCheck',
    descriptionKey: 'dashboard.widgets.healthCheckDesc',
    icon: 'ShieldCheck',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['health'],
    ...SINGLE_INSTANCE_POLICY,
  },
  'updates-available': {
    type: 'updates-available',
    titleKey: 'dashboard.widgets.updatesAvailable',
    descriptionKey: 'dashboard.widgets.updatesAvailableDesc',
    icon: 'ArrowUpCircle',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['environments', 'packages'],
    ...SINGLE_INSTANCE_POLICY,
  },
  'welcome': {
    type: 'welcome',
    titleKey: 'dashboard.widgets.welcomeTitle',
    descriptionKey: 'dashboard.widgets.welcomeDesc',
    icon: 'Sparkles',
    defaultSize: 'full',
    minSize: 'lg',
    category: 'overview',
    dataSources: ['environments', 'packages', 'settings'],
    ...SINGLE_INSTANCE_POLICY,
  },
  'toolbox-favorites': {
    type: 'toolbox-favorites',
    titleKey: 'dashboard.widgets.toolboxFavorites',
    descriptionKey: 'dashboard.widgets.toolboxFavoritesDesc',
    icon: 'Wrench',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'tools',
    dataSources: ['toolbox'],
    ...MULTI_INSTANCE_POLICY,
  },
  'attention-center': {
    type: 'attention-center',
    titleKey: 'dashboard.widgets.attentionCenter',
    descriptionKey: 'dashboard.widgets.attentionCenterDesc',
    icon: 'BellRing',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['downloads', 'health', 'packages', 'settings'],
    defaultSettings: {
      maxItems: 3,
    },
    ...SINGLE_INSTANCE_POLICY,
  },
  'workspace-trends': {
    type: 'workspace-trends',
    titleKey: 'dashboard.widgets.workspaceTrends',
    descriptionKey: 'dashboard.widgets.workspaceTrendsDesc',
    icon: 'ChartNoAxesCombined',
    defaultSize: 'lg',
    minSize: 'md',
    category: 'charts',
    dataSources: ['activity', 'downloads', 'packages'],
    defaultSettings: {
      range: '7d',
      metric: 'installations',
      viewMode: 'single',
      useSharedRange: true,
    },
    analytics: {
      supportsSharedRange: true,
      supportedModes: ['single', 'comparison'],
      defaultMode: 'single',
    },
    ...MULTI_INSTANCE_POLICY,
  },
  'provider-health-matrix': {
    type: 'provider-health-matrix',
    titleKey: 'dashboard.widgets.providerHealthMatrix',
    descriptionKey: 'dashboard.widgets.providerHealthMatrixDesc',
    icon: 'ShieldEllipsis',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['health'],
    defaultSettings: {
      groupBy: 'provider',
      showHealthy: true,
      viewMode: 'status-list',
    },
    analytics: {
      supportsSharedRange: false,
      supportedModes: ['status-list', 'heatmap'],
      defaultMode: 'status-list',
    },
    ...MULTI_INSTANCE_POLICY,
  },
  'recent-activity-feed': {
    type: 'recent-activity-feed',
    titleKey: 'dashboard.widgets.recentActivityFeed',
    descriptionKey: 'dashboard.widgets.recentActivityFeedDesc',
    icon: 'History',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'lists',
    dataSources: ['activity', 'downloads', 'packages', 'toolbox'],
    defaultSettings: {
      limit: 5,
      useSharedRange: true,
    },
    analytics: {
      supportsSharedRange: true,
      supportedModes: ['feed'],
      defaultMode: 'feed',
    },
    ...MULTI_INSTANCE_POLICY,
  },
  projects: {
    type: 'projects',
    titleKey: 'dashboard.widgets.projects',
    descriptionKey: 'dashboard.widgets.projectsDesc',
    icon: 'FolderGit2',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'lists',
    dataSources: ['environments'],
    ...MULTI_INSTANCE_POLICY,
  },
  'git-quick-access': {
    type: 'git-quick-access',
    titleKey: 'dashboard.widgets.gitQuickAccess',
    descriptionKey: 'dashboard.widgets.gitQuickAccessDesc',
    icon: 'GitBranch',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'tools',
    dataSources: ['git'],
    defaultSettings: {
      showPinned: true,
      recentLimit: 5,
      pathDisplayMode: 'tilde',
    },
    ...SINGLE_INSTANCE_POLICY,
  },
  'download-live': {
    type: 'download-live',
    titleKey: 'dashboard.widgets.downloadLive',
    descriptionKey: 'dashboard.widgets.downloadLiveDesc',
    icon: 'DownloadCloud',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'charts',
    dataSources: ['downloads'],
    defaultSettings: {
      windowSeconds: 60,
      showFailedOnly: false,
      taskRowLimit: 3,
    },
    ...SINGLE_INSTANCE_POLICY,
  },
  'log-alerts': {
    type: 'log-alerts',
    titleKey: 'dashboard.widgets.logAlerts',
    descriptionKey: 'dashboard.widgets.logAlertsDesc',
    icon: 'AlertTriangle',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['log'],
    defaultSettings: {
      itemLimit: 5,
      minLevel: 'warn',
      maskPaths: true,
    },
    ...SINGLE_INSTANCE_POLICY,
  },
  'package-conflicts': {
    type: 'package-conflicts',
    titleKey: 'dashboard.widgets.packageConflicts',
    descriptionKey: 'dashboard.widgets.packageConflictsDesc',
    icon: 'AlertOctagon',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['packages'],
    defaultSettings: {
      hideWhenEmpty: false,
      itemLimit: 4,
      groupByProvider: false,
    },
    ...SINGLE_INSTANCE_POLICY,
  },
  'system-monitor': {
    type: 'system-monitor',
    titleKey: 'dashboard.widgets.systemMonitor',
    descriptionKey: 'dashboard.widgets.systemMonitorDesc',
    icon: 'Gauge',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'overview',
    dataSources: ['system'],
    defaultSettings: {
      sampleIntervalMs: 2000,
      historyPoints: 30,
      showNetwork: true,
    },
    ...SINGLE_INSTANCE_POLICY,
  },
  'terminal-launcher': {
    type: 'terminal-launcher',
    titleKey: 'dashboard.widgets.terminalLauncher',
    descriptionKey: 'dashboard.widgets.terminalLauncherDesc',
    icon: 'SquareTerminal',
    defaultSize: 'md',
    minSize: 'sm',
    category: 'tools',
    dataSources: ['terminal'],
    defaultSettings: {
      showRecent: true,
      buttonCount: 4,
      sortBy: 'default-first',
    },
    ...SINGLE_INSTANCE_POLICY,
  },
  'changelog-whats-new': {
    type: 'changelog-whats-new',
    titleKey: 'dashboard.widgets.changelogWhatsNew',
    descriptionKey: 'dashboard.widgets.changelogWhatsNewDesc',
    icon: 'Megaphone',
    defaultSize: 'lg',
    minSize: 'md',
    category: 'overview',
    dataSources: ['settings'],
    defaultSettings: {
      autoHideAfterSeen: true,
      showHeroImage: true,
      collapseFixes: true,
    },
    ...SINGLE_INSTANCE_POLICY,
  },
};

export const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: 'w-welcome', type: 'welcome', size: 'full', visible: true },
  { id: 'w-stats', type: 'stats-overview', size: 'full', visible: false },
  {
    id: 'w-trends',
    type: 'workspace-trends',
    size: 'lg',
    visible: true,
    settings: { range: '7d', metric: 'installations', viewMode: 'single', useSharedRange: true },
  },
  {
    id: 'w-log-alerts',
    type: 'log-alerts',
    size: 'md',
    visible: true,
    settings: { itemLimit: 5, minLevel: 'warn', maskPaths: true },
  },
  {
    id: 'w-pkg-conflicts',
    type: 'package-conflicts',
    size: 'md',
    visible: true,
    settings: { hideWhenEmpty: false, itemLimit: 4, groupByProvider: false },
  },
  {
    id: 'w-attention',
    type: 'attention-center',
    size: 'md',
    visible: true,
    settings: { maxItems: 3 },
  },
  { id: 'w-health', type: 'health-check', size: 'md', visible: true },
  { id: 'w-updates', type: 'updates-available', size: 'md', visible: true },
  {
    id: 'w-changelog',
    type: 'changelog-whats-new',
    size: 'lg',
    visible: true,
    settings: { autoHideAfterSeen: true, showHeroImage: true, collapseFixes: true },
  },
  { id: 'w-search', type: 'quick-search', size: 'lg', visible: true },
  { id: 'w-actions', type: 'quick-actions', size: 'lg', visible: true },
  {
    id: 'w-health-matrix',
    type: 'provider-health-matrix',
    size: 'md',
    visible: true,
    settings: { groupBy: 'provider', showHealthy: true, viewMode: 'status-list' },
  },
  {
    id: 'w-download-live',
    type: 'download-live',
    size: 'md',
    visible: true,
    settings: { windowSeconds: 60, showFailedOnly: false, taskRowLimit: 3 },
  },
  {
    id: 'w-activity',
    type: 'activity-timeline',
    size: 'md',
    visible: true,
    settings: { range: '7d', viewMode: 'distribution', useSharedRange: true },
  },
  { id: 'w-env-chart', type: 'environment-chart', size: 'md', visible: true },
  { id: 'w-pkg-chart', type: 'package-chart', size: 'md', visible: true },
  { id: 'w-cache', type: 'cache-usage', size: 'md', visible: true },
  { id: 'w-downloads', type: 'download-stats', size: 'md', visible: true },
  {
    id: 'w-recent-activity',
    type: 'recent-activity-feed',
    size: 'md',
    visible: true,
    settings: { limit: 5, useSharedRange: true },
  },
  { id: 'w-envs', type: 'environment-list', size: 'md', visible: true },
  { id: 'w-pkgs', type: 'package-list', size: 'md', visible: true },
  {
    id: 'w-git-quick',
    type: 'git-quick-access',
    size: 'md',
    visible: true,
    settings: { showPinned: true, recentLimit: 5, pathDisplayMode: 'tilde' },
  },
  {
    id: 'w-terminal-launcher',
    type: 'terminal-launcher',
    size: 'md',
    visible: true,
    settings: { showRecent: true, buttonCount: 4, sortBy: 'default-first' },
  },
  {
    id: 'w-system-monitor',
    type: 'system-monitor',
    size: 'md',
    visible: true,
    settings: { sampleIntervalMs: 2000, historyPoints: 30, showNetwork: true },
  },
  { id: 'w-system', type: 'system-info', size: 'md', visible: true },
  { id: 'w-wsl', type: 'wsl-status', size: 'md', visible: true },
];

export function getDefaultVisualContext(): DashboardVisualContext {
  return {
    range: '7d',
  };
}

const DEFAULT_DASHBOARD_PRESENTATION: DashboardPresentation = {
  density: 'comfortable',
  emphasis: 'balanced',
  followGlobalDensity: false,
};

const DENSITY_VALUES: ReadonlySet<DashboardPresentationDensity> = new Set([
  'comfortable',
  'compact',
  'spacious',
]);

export const DEFAULT_DASHBOARD_STYLE_PRESET_ID: DashboardStylePresetId = 'balanced-workbench';

interface DashboardState {
  widgets: WidgetConfig[];
  visualContext: DashboardVisualContext;
  activeStylePresetId: DashboardStyleSelectionId;
  presentation: DashboardPresentation;
  isCustomizing: boolean;
  isEditMode: boolean;
  activeEditTab: EditDrawerTab;
  widgetLibraryFilter: WidgetLibraryFilter;

  // Actions
  setWidgets: (widgets: WidgetConfig[]) => void;
  addWidget: (type: WidgetType) => void;
  removeWidget: (id: string) => void;
  updateWidget: (id: string, updates: Partial<WidgetConfig>) => void;
  setVisualContext: (updates: Partial<DashboardVisualContext>) => void;
  reorderWidgets: (oldIndex: number, newIndex: number) => void;
  toggleWidgetVisibility: (id: string) => void;
  setIsCustomizing: (value: boolean) => void;
  setIsEditMode: (value: boolean) => void;
  setActiveEditTab: (tab: EditDrawerTab) => void;
  setWidgetLibraryFilter: (filter: WidgetLibraryFilter) => void;
  setPresentationDensity: (density: DashboardPresentationDensity) => void;
  setFollowGlobalDensity: (followGlobalDensity: boolean) => void;
  applyStylePreset: (presetId: DashboardStylePresetId) => void;
  restoreActiveStylePreset: () => void;
  hasActiveStylePresetDiverged: () => boolean;
  resetToDefault: () => void;
}

type PersistedDashboardState = {
  widgets?: unknown;
  visualContext?: unknown;
  activeStylePresetId?: unknown;
  presentation?: unknown;
};

const WIDGET_SIZE_SET = new Set<WidgetSize>(['sm', 'md', 'lg', 'full']);

let widgetCounter = 0;

function cloneWidgetSettings(settings: WidgetSettings | undefined): WidgetSettings | undefined {
  return settings ? { ...settings } : undefined;
}

function cloneWidget(widget: WidgetConfig): WidgetConfig {
  return {
    ...widget,
    settings: cloneWidgetSettings(widget.settings),
  };
}

function cloneDashboardPresentation(presentation: DashboardPresentation): DashboardPresentation {
  return { ...presentation };
}

export function getDefaultWidgets(): WidgetConfig[] {
  return DEFAULT_WIDGETS.map(cloneWidget);
}

export function getDefaultDashboardPresentation(): DashboardPresentation {
  return cloneDashboardPresentation(DEFAULT_DASHBOARD_PRESENTATION);
}

function withUpdatedWidget(
  widgets: WidgetConfig[],
  id: string,
  updates: Partial<WidgetConfig>,
): WidgetConfig[] {
  return widgets.map((widget) => {
    if (widget.id !== id) {
      return widget;
    }

    const next: WidgetConfig = {
      ...widget,
      ...updates,
    };

    if (!isWidgetSize(next.size)) {
      next.size = getWidgetDefinition(widget.type).defaultSize;
    }

    if (typeof next.visible !== 'boolean') {
      next.visible = widget.visible;
    }

    next.settings = normalizeWidgetSettings(widget.type, next.settings);

    return next;
  });
}

function getWidgetDefinition(type: WidgetType): WidgetDefinition {
  return WIDGET_DEFINITIONS[type];
}

export function getDefaultWidgetSettings(type: WidgetType): WidgetSettings | undefined {
  return cloneWidgetSettings(getWidgetDefinition(type).defaultSettings);
}

function isWidgetSize(value: unknown): value is WidgetSize {
  return typeof value === 'string' && WIDGET_SIZE_SET.has(value as WidgetSize);
}

function isWidgetType(value: unknown): value is WidgetType {
  return typeof value === 'string' && value in WIDGET_DEFINITIONS;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeDashboardVisualContext(value: unknown): DashboardVisualContext {
  const raw = isRecord(value) ? value : {};
  return {
    range: raw.range === '30d' ? '30d' : '7d',
  };
}

function normalizeDashboardPresentation(value: unknown): DashboardPresentation {
  const raw = isRecord(value) ? value : {};
  const density: DashboardPresentationDensity = DENSITY_VALUES.has(raw.density as DashboardPresentationDensity)
    ? (raw.density as DashboardPresentationDensity)
    : 'comfortable';
  return {
    density,
    emphasis: raw.emphasis === 'strong' ? 'strong' : 'balanced',
    followGlobalDensity: typeof raw.followGlobalDensity === 'boolean' ? raw.followGlobalDensity : false,
  };
}

function normalizeWidgetSettings(type: WidgetType, value: unknown): WidgetSettings | undefined {
  const defaultSettings = getDefaultWidgetSettings(type);
  if (!defaultSettings) {
    return undefined;
  }

  const raw = isRecord(value) ? value : {};

  switch (type) {
    case 'attention-center':
      return {
        maxItems: raw.maxItems === 5 ? 5 : 3,
      };
    case 'workspace-trends':
      return {
        range: raw.range === '30d' ? '30d' : '7d',
        metric: raw.metric === 'downloads' || raw.metric === 'updates' ? raw.metric : 'installations',
        viewMode: raw.viewMode === 'comparison' ? 'comparison' : 'single',
        useSharedRange: typeof raw.useSharedRange === 'boolean' ? raw.useSharedRange : true,
      };
    case 'provider-health-matrix':
      return {
        groupBy: raw.groupBy === 'environment' ? 'environment' : 'provider',
        showHealthy: typeof raw.showHealthy === 'boolean' ? raw.showHealthy : true,
        viewMode: raw.viewMode === 'heatmap' ? 'heatmap' : 'status-list',
      };
    case 'activity-timeline':
      return {
        range: raw.range === '30d' ? '30d' : '7d',
        viewMode: raw.viewMode === 'intensity' ? 'intensity' : 'distribution',
        useSharedRange: typeof raw.useSharedRange === 'boolean' ? raw.useSharedRange : true,
      };
    case 'recent-activity-feed':
      return {
        limit: raw.limit === 10 ? 10 : 5,
        useSharedRange: typeof raw.useSharedRange === 'boolean' ? raw.useSharedRange : true,
      };
    case 'git-quick-access':
      return {
        showPinned: typeof raw.showPinned === 'boolean' ? raw.showPinned : true,
        recentLimit: raw.recentLimit === 3 || raw.recentLimit === 10 ? raw.recentLimit : 5,
        pathDisplayMode:
          raw.pathDisplayMode === 'full' || raw.pathDisplayMode === 'basename'
            ? raw.pathDisplayMode
            : 'tilde',
      };
    case 'download-live':
      return {
        windowSeconds: raw.windowSeconds === 300 ? 300 : 60,
        showFailedOnly: typeof raw.showFailedOnly === 'boolean' ? raw.showFailedOnly : false,
        taskRowLimit: raw.taskRowLimit === 5 ? 5 : 3,
      };
    case 'log-alerts':
      return {
        itemLimit: raw.itemLimit === 10 ? 10 : 5,
        minLevel: raw.minLevel === 'error' ? 'error' : 'warn',
        maskPaths: typeof raw.maskPaths === 'boolean' ? raw.maskPaths : true,
      };
    case 'package-conflicts':
      return {
        hideWhenEmpty: typeof raw.hideWhenEmpty === 'boolean' ? raw.hideWhenEmpty : false,
        itemLimit: raw.itemLimit === 3 || raw.itemLimit === 6 ? raw.itemLimit : 4,
        groupByProvider: typeof raw.groupByProvider === 'boolean' ? raw.groupByProvider : false,
      };
    case 'system-monitor':
      return {
        sampleIntervalMs:
          raw.sampleIntervalMs === 1000 || raw.sampleIntervalMs === 5000
            ? raw.sampleIntervalMs
            : 2000,
        historyPoints: raw.historyPoints === 60 ? 60 : 30,
        showNetwork: typeof raw.showNetwork === 'boolean' ? raw.showNetwork : true,
      };
    case 'terminal-launcher':
      return {
        showRecent: typeof raw.showRecent === 'boolean' ? raw.showRecent : true,
        buttonCount: raw.buttonCount === 3 || raw.buttonCount === 6 ? raw.buttonCount : 4,
        sortBy:
          raw.sortBy === 'recent' || raw.sortBy === 'alphabetical'
            ? raw.sortBy
            : 'default-first',
      };
    case 'changelog-whats-new':
      return {
        autoHideAfterSeen: typeof raw.autoHideAfterSeen === 'boolean' ? raw.autoHideAfterSeen : true,
        showHeroImage: typeof raw.showHeroImage === 'boolean' ? raw.showHeroImage : true,
        collapseFixes: typeof raw.collapseFixes === 'boolean' ? raw.collapseFixes : true,
      };
    default:
      return defaultSettings;
  }
}

function ensureUniqueId(id: string, usedIds: Set<string>): string {
  if (!usedIds.has(id)) {
    usedIds.add(id);
    return id;
  }

  let next = 2;
  let candidate = `${id}-${next}`;
  while (usedIds.has(candidate)) {
    next += 1;
    candidate = `${id}-${next}`;
  }
  usedIds.add(candidate);
  return candidate;
}

function normalizeLegacyWidgetsV1(rawWidgets: unknown): unknown[] {
  if (!Array.isArray(rawWidgets)) {
    return [];
  }

  const widgets = [...rawWidgets];
  const existingTypes = new Set(
    widgets
      .map((item) => (item && typeof item === 'object' ? (item as { type?: unknown }).type : undefined))
      .filter((type): type is WidgetType => isWidgetType(type)),
  );

  if (!existingTypes.has('health-check')) {
    widgets.splice(3, 0, { id: 'w-health', type: 'health-check', size: 'md', visible: true });
  }
  if (!existingTypes.has('updates-available')) {
    widgets.splice(4, 0, { id: 'w-updates', type: 'updates-available', size: 'md', visible: true });
  }
  if (!existingTypes.has('welcome')) {
    widgets.unshift({ id: 'w-welcome', type: 'welcome', size: 'full', visible: true });
  }

  return widgets;
}

function withPolicyConstraints(widgets: WidgetConfig[]): WidgetConfig[] {
  const constrained: WidgetConfig[] = [];
  const typeCounts = new Map<WidgetType, number>();

  for (const widget of widgets) {
    const def = getWidgetDefinition(widget.type);
    const count = typeCounts.get(widget.type) ?? 0;
    const maxInstances = def.maxInstances ?? (def.allowMultiple ? Number.POSITIVE_INFINITY : 1);
    if (count >= maxInstances) {
      continue;
    }
    constrained.push(widget);
    typeCounts.set(widget.type, count + 1);
  }

  for (const def of Object.values(WIDGET_DEFINITIONS)) {
    if (!def.required) {
      continue;
    }

    const requiredCount = typeCounts.get(def.type) ?? 0;
    if (requiredCount > 0) {
      continue;
    }

    const fallback = DEFAULT_WIDGETS.find((widget) => widget.type === def.type);
    const restored = fallback
      ? cloneWidget(fallback)
      : {
          id: `w-${def.type}-required`,
          type: def.type,
          size: def.defaultSize,
          visible: def.defaultVisible,
        };

    restored.id = ensureUniqueId(restored.id, new Set(constrained.map((item) => item.id)));
    constrained.push(restored);
    typeCounts.set(def.type, 1);
  }

  return constrained;
}

export function normalizeDashboardWidgets(rawWidgets: unknown): WidgetConfig[] {
  if (!Array.isArray(rawWidgets)) {
    return getDefaultWidgets();
  }

  const normalized: WidgetConfig[] = [];
  const usedIds = new Set<string>();

  rawWidgets.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      return;
    }

    const raw = item as Record<string, unknown>;
    if (!isWidgetType(raw.type)) {
      return;
    }

    const def = getWidgetDefinition(raw.type);

    const baseId = typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim()
      : `w-${raw.type}-restored-${index + 1}`;

    normalized.push({
      id: ensureUniqueId(baseId, usedIds),
      type: raw.type,
      size: isWidgetSize(raw.size) ? raw.size : def.defaultSize,
      visible: typeof raw.visible === 'boolean' ? raw.visible : def.defaultVisible,
      settings: normalizeWidgetSettings(raw.type, raw.settings),
    });
  });

  const constrained = withPolicyConstraints(normalized);
  if (constrained.length === 0) {
    return getDefaultWidgets();
  }

  return constrained;
}

function generateWidgetId(type: WidgetType): string {
  widgetCounter += 1;
  return `w-${type}-${Date.now()}-${widgetCounter}`;
}

function createSnapshotKey(snapshot: {
  widgets: WidgetConfig[];
  visualContext: DashboardVisualContext;
  presentation: DashboardPresentation;
}): string {
  return JSON.stringify({
    widgets: snapshot.widgets.map((widget) => ({
      id: widget.id,
      type: widget.type,
      size: widget.size,
      visible: widget.visible,
      settings: widget.settings,
    })),
    visualContext: snapshot.visualContext,
    presentation: snapshot.presentation,
  });
}

function cloneStylePreset(preset: DashboardStylePreset): DashboardStylePreset {
  return {
    ...preset,
    widgets: preset.widgets.map(cloneWidget),
    visualContext: { ...preset.visualContext },
    presentation: cloneDashboardPresentation(preset.presentation),
  };
}

function buildBalancedWorkbenchPreset(): DashboardStylePreset {
  return {
    id: 'balanced-workbench',
    titleKey: 'dashboard.stylePresets.balancedWorkbench.title',
    descriptionKey: 'dashboard.stylePresets.balancedWorkbench.description',
    widgets: getDefaultWidgets(),
    visualContext: getDefaultVisualContext(),
    presentation: getDefaultDashboardPresentation(),
  };
}

function buildFocusFlowPreset(): DashboardStylePreset {
  return {
    id: 'focus-flow',
    titleKey: 'dashboard.stylePresets.focusFlow.title',
    descriptionKey: 'dashboard.stylePresets.focusFlow.description',
    widgets: normalizeDashboardWidgets([
      { id: 'w-welcome', type: 'welcome', size: 'full', visible: true },
      { id: 'w-changelog', type: 'changelog-whats-new', size: 'lg', visible: true, settings: { autoHideAfterSeen: true, showHeroImage: true, collapseFixes: true } },
      { id: 'w-log-alerts', type: 'log-alerts', size: 'md', visible: true, settings: { itemLimit: 5, minLevel: 'warn', maskPaths: true } },
      { id: 'w-pkg-conflicts', type: 'package-conflicts', size: 'md', visible: true, settings: { hideWhenEmpty: true, itemLimit: 4, groupByProvider: false } },
      { id: 'w-search', type: 'quick-search', size: 'lg', visible: true },
      { id: 'w-actions', type: 'quick-actions', size: 'lg', visible: true },
      { id: 'w-attention', type: 'attention-center', size: 'md', visible: true, settings: { maxItems: 5 } },
      { id: 'w-recent-activity', type: 'recent-activity-feed', size: 'md', visible: true, settings: { limit: 10, useSharedRange: true } },
      { id: 'w-envs', type: 'environment-list', size: 'md', visible: true },
      { id: 'w-pkgs', type: 'package-list', size: 'md', visible: true },
      { id: 'w-updates', type: 'updates-available', size: 'md', visible: true },
      { id: 'w-git-quick', type: 'git-quick-access', size: 'md', visible: true, settings: { showPinned: true, recentLimit: 5, pathDisplayMode: 'tilde' } },
      { id: 'w-terminal-launcher', type: 'terminal-launcher', size: 'md', visible: true, settings: { showRecent: true, buttonCount: 4, sortBy: 'default-first' } },
    ]),
    visualContext: { range: '7d' },
    presentation: {
      density: 'comfortable',
      emphasis: 'strong',
      followGlobalDensity: false,
    },
  };
}

function buildAnalyticsDeckPreset(): DashboardStylePreset {
  return {
    id: 'analytics-deck',
    titleKey: 'dashboard.stylePresets.analyticsDeck.title',
    descriptionKey: 'dashboard.stylePresets.analyticsDeck.description',
    widgets: normalizeDashboardWidgets([
      { id: 'w-changelog', type: 'changelog-whats-new', size: 'lg', visible: true, settings: { autoHideAfterSeen: true, showHeroImage: false, collapseFixes: true } },
      { id: 'w-trends', type: 'workspace-trends', size: 'full', visible: true, settings: { range: '30d', metric: 'downloads', viewMode: 'comparison', useSharedRange: true } },
      { id: 'w-health-matrix', type: 'provider-health-matrix', size: 'lg', visible: true, settings: { groupBy: 'provider', showHealthy: true, viewMode: 'heatmap' } },
      { id: 'w-activity', type: 'activity-timeline', size: 'lg', visible: true, settings: { range: '30d', viewMode: 'intensity', useSharedRange: true } },
      { id: 'w-download-live', type: 'download-live', size: 'md', visible: true, settings: { windowSeconds: 300, showFailedOnly: false, taskRowLimit: 5 } },
      { id: 'w-recent-activity', type: 'recent-activity-feed', size: 'md', visible: true, settings: { limit: 10, useSharedRange: true } },
      { id: 'w-downloads', type: 'download-stats', size: 'md', visible: true },
      { id: 'w-env-chart', type: 'environment-chart', size: 'md', visible: true },
      { id: 'w-pkg-chart', type: 'package-chart', size: 'md', visible: true },
      { id: 'w-system-monitor', type: 'system-monitor', size: 'md', visible: true, settings: { sampleIntervalMs: 2000, historyPoints: 60, showNetwork: true } },
      { id: 'w-system', type: 'system-info', size: 'md', visible: true },
    ]),
    visualContext: { range: '30d' },
    presentation: {
      density: 'compact',
      emphasis: 'strong',
      followGlobalDensity: false,
    },
  };
}

export const DASHBOARD_STYLE_PRESETS: Record<DashboardStylePresetId, DashboardStylePreset> = {
  'balanced-workbench': buildBalancedWorkbenchPreset(),
  'focus-flow': buildFocusFlowPreset(),
  'analytics-deck': buildAnalyticsDeckPreset(),
};

function isDashboardStylePresetId(value: unknown): value is DashboardStylePresetId {
  return typeof value === 'string' && value in DASHBOARD_STYLE_PRESETS;
}

function getStylePresetById(presetId: DashboardStylePresetId): DashboardStylePreset {
  return cloneStylePreset(DASHBOARD_STYLE_PRESETS[presetId]);
}

function doesSnapshotMatchPreset(
  widgets: WidgetConfig[],
  visualContext: DashboardVisualContext,
  presentation: DashboardPresentation,
  presetId: DashboardStylePresetId,
): boolean {
  const preset = DASHBOARD_STYLE_PRESETS[presetId];
  return createSnapshotKey({
    widgets,
    visualContext,
    presentation,
  }) === createSnapshotKey({
    widgets: preset.widgets,
    visualContext: preset.visualContext,
    presentation: preset.presentation,
  });
}

function normalizeDashboardStyleSelection(
  value: unknown,
  widgets: WidgetConfig[],
  visualContext: DashboardVisualContext,
  presentation: DashboardPresentation,
): DashboardStyleSelectionId {
  if (value === 'custom') {
    return 'custom';
  }

  if (isDashboardStylePresetId(value)) {
    return value;
  }

  return doesSnapshotMatchPreset(
    widgets,
    visualContext,
    presentation,
    DEFAULT_DASHBOARD_STYLE_PRESET_ID,
  )
    ? DEFAULT_DASHBOARD_STYLE_PRESET_ID
    : 'custom';
}

export function getWidgetTypeCount(widgets: readonly WidgetConfig[], type: WidgetType): number {
  return widgets.reduce((count, widget) => (widget.type === type ? count + 1 : count), 0);
}

export function canAddWidgetType(widgets: readonly WidgetConfig[], type: WidgetType): boolean {
  const def = getWidgetDefinition(type);
  const count = getWidgetTypeCount(widgets, type);
  const maxInstances = def.maxInstances ?? (def.allowMultiple ? Number.POSITIVE_INFINITY : 1);
  return count < maxInstances;
}

export function canRemoveWidgetById(widgets: readonly WidgetConfig[], id: string): boolean {
  const target = widgets.find((widget) => widget.id === id);
  if (!target) {
    return false;
  }

  const def = getWidgetDefinition(target.type);
  if (!def.required) {
    return true;
  }

  return getWidgetTypeCount(widgets, target.type) > 1;
}

export function canToggleWidgetVisibilityById(widgets: readonly WidgetConfig[], id: string): boolean {
  const target = widgets.find((widget) => widget.id === id);
  if (!target) {
    return false;
  }

  const def = getWidgetDefinition(target.type);
  if (!def.required) {
    return true;
  }

  if (!target.visible) {
    return true;
  }

  const visibleCount = widgets.filter((widget) => widget.type === target.type && widget.visible).length;
  return visibleCount > 1;
}

export const useDashboardStore = create<DashboardState>()(
  persist(
    (set, get) => ({
      widgets: getDefaultWidgets(),
      visualContext: getDefaultVisualContext(),
      activeStylePresetId: DEFAULT_DASHBOARD_STYLE_PRESET_ID,
      presentation: getDefaultDashboardPresentation(),
      isCustomizing: false,
      isEditMode: false,
      activeEditTab: 'library',
      widgetLibraryFilter: 'all',

      setWidgets: (widgets) => set({ widgets: normalizeDashboardWidgets(widgets) }),

      addWidget: (type) =>
        set((state) => {
          if (!canAddWidgetType(state.widgets, type)) {
            return state;
          }

          const def = getWidgetDefinition(type);
          const newWidget: WidgetConfig = {
            id: generateWidgetId(type),
            type,
            size: def.defaultSize,
            visible: def.defaultVisible,
            settings: getDefaultWidgetSettings(type),
          };

          return { widgets: [...state.widgets, newWidget] };
        }),

      removeWidget: (id) =>
        set((state) => {
          if (!canRemoveWidgetById(state.widgets, id)) {
            return state;
          }

          return {
            widgets: state.widgets.filter((widget) => widget.id !== id),
          };
        }),

      updateWidget: (id, updates) =>
        set((state) => ({
          widgets: withUpdatedWidget(state.widgets, id, updates),
        })),

      setVisualContext: (updates) =>
        set((state) => ({
          visualContext: normalizeDashboardVisualContext({
            ...state.visualContext,
            ...updates,
          }),
        })),

      reorderWidgets: (oldIndex, newIndex) =>
        set((state) => {
          if (oldIndex < 0 || newIndex < 0 || oldIndex >= state.widgets.length || newIndex >= state.widgets.length) {
            return state;
          }

          const newWidgets = [...state.widgets];
          const [removed] = newWidgets.splice(oldIndex, 1);
          newWidgets.splice(newIndex, 0, removed);
          return { widgets: newWidgets };
        }),

      toggleWidgetVisibility: (id) =>
        set((state) => {
          if (!canToggleWidgetVisibilityById(state.widgets, id)) {
            return state;
          }

          return {
            widgets: state.widgets.map((widget) =>
              widget.id === id ? { ...widget, visible: !widget.visible } : widget,
            ),
          };
        }),

      setIsCustomizing: (isCustomizing) => set({ isCustomizing }),

      setIsEditMode: (isEditMode) => set({ isEditMode }),

      setActiveEditTab: (activeEditTab) => set({ activeEditTab }),

      setWidgetLibraryFilter: (widgetLibraryFilter) => set({ widgetLibraryFilter }),

      setPresentationDensity: (density) =>
        set((state) => ({
          presentation: {
            ...state.presentation,
            density,
          },
        })),

      setFollowGlobalDensity: (followGlobalDensity) =>
        set((state) => ({
          presentation: {
            ...state.presentation,
            followGlobalDensity,
          },
        })),

      applyStylePreset: (presetId) => {
        const preset = getStylePresetById(presetId);
        set({
          widgets: preset.widgets,
          visualContext: preset.visualContext,
          activeStylePresetId: preset.id,
          presentation: preset.presentation,
        });
      },

      restoreActiveStylePreset: () => {
        const state = get();
        if (state.activeStylePresetId === 'custom') {
          return;
        }

        const preset = getStylePresetById(state.activeStylePresetId);
        set({
          widgets: preset.widgets,
          visualContext: preset.visualContext,
          presentation: preset.presentation,
        });
      },

      hasActiveStylePresetDiverged: () => {
        const state = get();
        if (state.activeStylePresetId === 'custom') {
          return false;
        }

        return !doesSnapshotMatchPreset(
          state.widgets,
          state.visualContext,
          state.presentation,
          state.activeStylePresetId,
        );
      },

      resetToDefault: () => set({
        widgets: getDefaultWidgets(),
        visualContext: getDefaultVisualContext(),
        activeStylePresetId: DEFAULT_DASHBOARD_STYLE_PRESET_ID,
        presentation: getDefaultDashboardPresentation(),
      }),
    }),
    {
      name: 'cognia-dashboard',
      storage: createJSONStorage(() => localStorage),
      version: 6,
      migrate: (persistedState, version) => {
        const state = (persistedState ?? {}) as PersistedDashboardState;
        const widgetsSource = version < 2
          ? normalizeLegacyWidgetsV1(state.widgets)
          : state.widgets;

        const widgets = normalizeDashboardWidgets(widgetsSource);
        const visualContext = normalizeDashboardVisualContext(state.visualContext);
        const presentation = normalizeDashboardPresentation(state.presentation);
        const hasLegacyDashboardState = version < 6 && (state.widgets !== undefined || state.visualContext !== undefined);
        const activeStylePresetId = hasLegacyDashboardState
          ? 'custom'
          : normalizeDashboardStyleSelection(
              state.activeStylePresetId,
              widgets,
              visualContext,
              presentation,
            );

        return {
          widgets,
          visualContext,
          activeStylePresetId,
          presentation: activeStylePresetId === 'custom' ? presentation : (
            isDashboardStylePresetId(activeStylePresetId)
              ? getStylePresetById(activeStylePresetId).presentation
              : getDefaultDashboardPresentation()
          ),
        } as DashboardState;
      },
      partialize: (state) => ({
        widgets: state.widgets,
        visualContext: state.visualContext,
        activeStylePresetId: state.activeStylePresetId,
        presentation: state.presentation,
      }),
    },
  ),
);
