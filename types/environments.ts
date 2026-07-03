/**
 * Shared types for environment components.
 * These types are used across multiple components in components/environments/.
 */

import type { EnvInstallProgressEvent, OutdatedReport } from './tauri';


// ============================================================================
// Batch Operations Types
// ============================================================================

/** A selected version for batch operations */
export interface SelectedVersion {
  envType: string;
  version: string;
}

/** Type of batch operation */
export type OperationType = 'install' | 'uninstall';

/** Result of a batch operation */
export interface OperationResult {
  successful: SelectedVersion[];
  failed: { version: SelectedVersion; error: string }[];
}

// ============================================================================
// Update Check Types (component-level)
// ============================================================================

/** Summary of update information for a single environment */
export interface EnvUpdateInfo {
  envType: string;
  currentVersion: string;
  latestVersion: string;
  latestStable: string | null;
  availableCount: number;
}

// ============================================================================
// Add Environment Dialog Types
// ============================================================================

/** Options for adding a new environment */
export interface AddEnvironmentOptions {
  autoSwitch: boolean;
  setAsDefault: boolean;
}

// ============================================================================
// Version Pinning / Upgrade Types (UI-level)
// ============================================================================

/** Pin scope for setting a version. */
export type PinScope = 'global' | 'project' | 'session';

/** Upgrade mode: respect pin precision vs bump to absolute latest. */
export type UpgradeMode = 'upgrade' | 'bump';

/** Phase of the interactive upgrade orchestration. */
export type UpgradePhase =
  | 'idle'
  | 'resolving'
  | 'installing'
  | 'pinning'
  | 'migratePrompt'
  | 'cleanupPrompt'
  | 'done'
  | 'error';

/** Provider option shape shared by environment components. */
export interface ProviderOption {
  id: string;
  name: string;
}

/** Interactive upgrade orchestration context (mise upgrade / `--bump`). */
export interface UpgradeContext {
  report: OutdatedReport;
  mode: UpgradeMode;
  toVersion: string;
}

// ============================================================================
// Environment List Filter / View Types
// ============================================================================

/** KPI/chip filter key on the environments hub. */
export type EnvironmentChipKey =
  | 'all'
  | 'installed'
  | 'notInstalled'
  | 'hasUpdates'
  | 'projectDetected';

/** Availability filter for the environment list. */
export type EnvironmentStatusFilter = 'all' | 'available' | 'unavailable';
/** Sort key for the environment list. */
export type EnvironmentSortBy = 'name' | 'installed_count' | 'provider';
/** Grid vs list rendering for the environment list. */
export type EnvironmentViewMode = 'grid' | 'list';

// ============================================================================
// Per-Environment Settings (camelCase UI mirror of the snake_case backend)
// ============================================================================

/** A single user-defined environment variable entry. */
export interface EnvVariable {
  key: string;
  value: string;
  enabled: boolean;
}

/** A configurable detection file toggle for an environment type. */
export interface DetectionFileConfig {
  fileName: string;
  enabled: boolean;
}

/** Persisted settings for a single logical environment type. */
export interface EnvironmentSettings {
  envVariables: EnvVariable[];
  detectionFiles: DetectionFileConfig[];
  autoSwitch: boolean;
}

// ============================================================================
// Installation Progress (view-model over the install progress event)
// ============================================================================

/** Install progress view-model driving the installation progress dialog. */
export interface InstallationProgress {
  envType: string;
  version: string;
  provider: string;
  step: EnvInstallProgressEvent['step'];
  phase?: EnvInstallProgressEvent['phase'];
  terminalState?: EnvInstallProgressEvent['terminalState'];
  failureClass?: EnvInstallProgressEvent['failureClass'];
  artifact?: EnvInstallProgressEvent['artifact'];
  stageMessage?: EnvInstallProgressEvent['stageMessage'];
  selectionRationale?: EnvInstallProgressEvent['selectionRationale'];
  retryable?: EnvInstallProgressEvent['retryable'];
  retryAfterSeconds?: EnvInstallProgressEvent['retryAfterSeconds'];
  attempt?: EnvInstallProgressEvent['attempt'];
  maxAttempts?: EnvInstallProgressEvent['maxAttempts'];
  progress: number;
  speed?: string;
  downloadedSize?: string;
  totalSize?: string;
  error?: string;
}

// ============================================================================
// Environment Detection (project + system) view-models
// ============================================================================

/** Whether a detected environment came from the system or a managed provider. */
export type DetectionScope = 'system' | 'managed';

/** A detected environment as surfaced to onboarding / the environments UI. */
export interface OnboardingDetectedEnvironment {
  detectionKey: string;
  envType: string;
  name: string;
  providerId?: string;
  providerName?: string;
  version: string;
  available: boolean;
  source?: string;
  sourcePath?: string | null;
  scope?: DetectionScope;
  compilerLabel?: string;
}

// ============================================================================
// Environment Workflow Continuity (data types; helpers live in
// lib/environment-workflow.ts)
// ============================================================================

/** Where an environment workflow was initiated from. */
export type EnvironmentWorkflowOrigin =
  | 'dashboard'
  | 'overview'
  | 'detail'
  | 'onboarding'
  | 'direct';

/** The kind of action tracked by the environment workflow. */
export type EnvironmentWorkflowActionKind =
  | 'install'
  | 'uninstall'
  | 'setGlobal'
  | 'setLocal'
  | 'refresh'
  | 'saveSettings'
  | 'applyProfile'
  | 'createShim'
  | 'removeShim'
  | 'regenerateShims'
  | 'setupPath'
  | 'removePath';

/** Status of a tracked workflow action. */
export type EnvironmentWorkflowActionStatus =
  | 'running'
  | 'success'
  | 'error'
  | 'blocked';

/** Carried context that lets a workflow resume across routes. */
export interface EnvironmentWorkflowContext {
  envType: string;
  origin: EnvironmentWorkflowOrigin;
  returnHref?: string | null;
  projectPath?: string | null;
  providerId?: string | null;
  updatedAt: number;
}

/** A single tracked workflow action and its outcome. */
export interface EnvironmentWorkflowAction {
  envType: string;
  action: EnvironmentWorkflowActionKind;
  status: EnvironmentWorkflowActionStatus;
  version?: string | null;
  providerId?: string | null;
  projectPath?: string | null;
  error?: string | null;
  retryable?: boolean;
  updatedAt: number;
}

/** Provider id ↔ logical env-type alias record. */
export interface ProviderAlias {
  id: string;
  env_type: string;
}
