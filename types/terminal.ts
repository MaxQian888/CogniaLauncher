import type {
  LaunchResult,
  ShellInfo,
  ShellType,
  ShellStartupMeasurement,
  ShellHealthResult,
  TerminalConfigMutationResult,
  TerminalConfigRestoreResult,
  TerminalProfile,
  TerminalEnvVarSummary,
  TerminalProfileTemplate,
  PSProfileInfo,
  PSModuleInfo,
  PSScriptInfo,
  ShellFrameworkInfo,
  ShellPlugin,
  FrameworkCacheInfo,
  TerminalHostInfo,
  LaunchOutcome,
  ProfileSource,
} from '@/types/tauri';

/** Terminal page navigation sections. Domain-level union shared by the page and
 * the nav component (the icon-bearing `TerminalSectionDef` stays in the nav). */
export type TerminalSection =
  | 'shell-environment'
  | 'frameworks'
  | 'env-vars'
  | 'profiles'
  | 'shell-config'
  | 'powershell'
  | 'network'
  | 'sync';

export type ProxyMode = 'global' | 'custom' | 'none';
export type TerminalActionStatus = 'idle' | 'loading' | 'success' | 'error';
export type TerminalConfigActionResult =
  | TerminalConfigMutationResult
  | TerminalConfigRestoreResult;
export type TerminalResourceKey =
  | 'profiles'
  | 'templates'
  | 'configEntries'
  | 'configMetadata'
  | 'proxyConfig'
  | 'proxyEnvVars'
  | 'shellEnvVars'
  | 'psProfiles'
  | 'psModules'
  | 'psScripts'
  | 'executionPolicy'
  | 'hosts'
  | 'syncPreview';

export type TerminalResourceState = Record<TerminalResourceKey, boolean>;

export type TerminalReadoutStatus =
  | 'ready'
  | 'missing-config'
  | 'unsupported'
  | 'failed'
  | 'stale';

export type TerminalReadoutFreshness = 'fresh' | 'stale';

export interface TerminalShellReadout {
  shellId: string;
  status: TerminalReadoutStatus;
  degradedReason: string | null;
  startupStatus: 'idle' | 'ready' | 'failed';
  startupFreshness: TerminalReadoutFreshness | null;
  healthStatus: 'idle' | 'ready' | 'failed';
  healthFreshness: TerminalReadoutFreshness | null;
  frameworkSummaryCount: number;
  pluginSummaryCount: number;
  lastUpdatedAt: number | null;
}

export interface TerminalFrameworkReadout {
  key: string;
  shellType: ShellType;
  status: TerminalReadoutStatus;
  degradedReason: string | null;
  pluginCount: number;
  freshness: TerminalReadoutFreshness;
  lastUpdatedAt: number | null;
}

export interface TerminalActionState<T> {
  status: TerminalActionStatus;
  message: string | null;
  result: T | null;
  updatedAt: number | null;
}

// ---- Terminal host readout (Workstream 1) ----

export interface TerminalHostReadout {
  hostId: string;
  status: TerminalReadoutStatus;
  degradedReason: string | null;
  freshness: TerminalReadoutFreshness;
  lastUpdatedAt: number | null;
}

// ---- Profile organization view (Workstream 3) ----

export interface ProfileGroupView {
  /** Group key; a synthetic key for "favorites" / "recent" / "ungrouped". */
  key: string;
  label: string;
  kind: 'favorites' | 'recent' | 'named' | 'ungrouped';
  profileIds: string[];
}

// ---- Config sync (Workstream 2) ----

export type SyncSourceId = 'windows-terminal' | 'vscode';

export interface SyncSource {
  id: SyncSourceId;
  name: string;
  available: boolean;
  /** Resolved settings file path, when located. */
  configPath: string | null;
  profileCount: number;
}

export type SyncEntryKind = 'add' | 'update' | 'conflict';

export interface SyncPreviewEntry {
  /** External profile name/key. */
  name: string;
  guid: string | null;
  kind: SyncEntryKind;
  /** Existing Cognia profile id this maps to, when updating/conflicting. */
  targetProfileId: string | null;
  /** Source the entry came from. */
  source: ProfileSource;
  /** Human-readable summary of the difference. */
  summary: string;
}

export interface SyncPreview {
  sourceId: SyncSourceId;
  configPath: string | null;
  toAdd: SyncPreviewEntry[];
  toUpdate: SyncPreviewEntry[];
  conflicts: SyncPreviewEntry[];
}

export interface SyncWriteResult {
  sourceId: SyncSourceId;
  configPath: string;
  backupPath: string | null;
  written: number;
  skipped: number;
  preservedUnknownKeys: boolean;
}

export interface UseTerminalState {
  shells: ShellInfo[];
  profiles: TerminalProfile[];
  templates: TerminalProfileTemplate[];
  psProfiles: PSProfileInfo[];
  psModules: PSModuleInfo[];
  psScripts: PSScriptInfo[];
  executionPolicy: [string, string][];
  frameworks: ShellFrameworkInfo[];
  plugins: ShellPlugin[];
  frameworkCacheStats: FrameworkCacheInfo[];
  frameworkCacheLoading: boolean;
  shellEnvVars: TerminalEnvVarSummary[];
  proxyEnvVars: [string, string][];
  startupMeasurements: Record<string, ShellStartupMeasurement>;
  healthResults: Record<string, ShellHealthResult>;
  shellReadouts: Record<string, TerminalShellReadout>;
  frameworkReadouts: Record<string, TerminalFrameworkReadout>;
  measuringShellId: string | null;
  checkingHealthShellId: string | null;
  selectedShellId: string | null;
  launchingProfileId: string | null;
  lastLaunchResult: {
    profileId: string;
    result: LaunchResult;
  } | null;
  // ---- Workstream 1: external launch + hosts ----
  hosts: TerminalHostInfo[];
  defaultHostId: string | null;
  hostsLoading: boolean;
  hostReadouts: Record<string, TerminalHostReadout>;
  lastLaunchOutcome: {
    profileId: string;
    outcome: LaunchOutcome;
  } | null;
  // ---- Workstream 2: config sync ----
  syncSources: SyncSource[];
  syncPreview: SyncPreview | null;
  syncPreviewLoading: boolean;
  proxyMode: ProxyMode;
  customProxy: string;
  noProxy: string;
  globalProxy: string;
  proxyConfigSaving: boolean;
  configMutationState: TerminalActionState<TerminalConfigActionResult>;
  proxySyncState: TerminalActionState<{
    proxyMode: ProxyMode;
    customProxy: string;
    noProxy: string;
    globalProxy: string;
    proxyEnvVars: [string, string][];
  }>;
  resourceStale: TerminalResourceState;
  shellsLoading: boolean;
  profilesLoading: boolean;
  psLoading: boolean;
  loading: boolean;
  error: string | null;
}
