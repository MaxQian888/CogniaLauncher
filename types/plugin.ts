/**
 * Plugin System Types for CogniaLauncher
 * Dynamic WASM plugin loading with Extism runtime
 */

import type { ToolCompatibility, ToolOrigin } from '@/types/tool-contract';

// ============================================================================
// Plugin Manifest & Metadata
// ============================================================================

export interface PluginManifest {
  plugin: PluginMeta;
  tools: PluginToolDeclaration[];
  permissions: PluginPermissions;
  locales: Record<string, Record<string, string>>;
}

export interface PluginPointSdkSupport {
  rust: boolean;
  typescript: boolean;
}

export interface PluginPointScaffoldSupport {
  builtin: boolean;
  external: boolean;
}

export interface PluginPointInventoryEntry {
  pointId: string;
  kind: string;
  sourceType: string;
  sourceId: string | null;
  entry: string | null;
  manifestPrerequisites: string[];
  capabilityDeclarations: string[];
  discoverable: boolean;
  blockingReason: string | null;
}

/**
 * A single entry in `plugins/extension-point-matrix.json`. The matrix is embedded
 * both on the frontend (plugin scaffolding UI) and in the Rust host (compile-time
 * `include_str!`). Kept structural so the JSON can be cast without a `typeof`
 * dependency on the raw import.
 */
export interface ExtensionPointDefinition {
  id: string;
  kind: string;
  description: string;
  uiMode?: string;
  manifestPrerequisites: string[];
  sdkSupport: PluginPointSdkSupport;
  scaffoldSupport: PluginPointScaffoldSupport;
  referenceExamples: string[];
}

export interface ExtensionPointMatrix {
  schemaVersion: number;
  generatedAt?: string;
  pluginPoints: ExtensionPointDefinition[];
}

/** Extension-point ids that produce a runnable tool. */
export type ToolExtensionPointId =
  | 'tool-text'
  | 'tool-declarative-ui'
  | 'tool-iframe-ui';

/** Optional (non-tool) extension-point ids a plugin may additionally declare. */
export type OptionalExtensionPointId =
  | 'event-listener'
  | 'log-listener'
  | 'settings-schema';

export interface PluginMeta {
  id: string;
  name: string;
  version: string;
  description: string;
  authors: string[];
  license: string | null;
  repository: string | null;
  homepage: string | null;
  minCogniaVersion: string | null;
  toolContractVersion?: string | null;
  compatibleCogniaVersions?: string | null;
  icon: { path: string } | null;
  /** Declarative activation events (see {@link PluginActivationEvent}). */
  activationEvents?: string[];
  /** Proposed (experimental) API proposals the plugin opts into. */
  enabledApiProposals?: string[];
}

/**
 * Declarative activation event. When a plugin declares these, it is eagerly
 * activated when a matching trigger fires (rather than lazily on first tool call).
 */
export type PluginActivationEvent =
  | '*'
  | 'onStartupFinished'
  | `onCommand:${string}`
  | `onView:${string}`
  | `onEvent:${string}`;

/**
 * A resolved command-palette contribution declared by a plugin
 * (`[[contributes.commands]]`), with its referenced tool entry resolved.
 */
export interface PluginCommandContribution {
  pluginId: string;
  pluginName: string;
  id: string;
  titleEn: string;
  titleZh: string | null;
  descriptionEn: string | null;
  descriptionZh: string | null;
  icon: string;
  tool: string;
  /** WASM entry of the referenced tool (empty when the tool is missing). */
  toolEntry: string;
  args: unknown | null;
  when: string | null;
  context: string | null;
  discoverable: boolean;
  exclusionReason: string | null;
}

/** Host-function stability tier (from the host contract). */
export type ApiStability = 'stable' | 'compat' | 'proposed';

/** A named group of proposed (experimental) host functions. */
export interface ApiProposal {
  name: string;
  functions: string[];
}

export interface PluginToolDeclaration {
  id: string;
  nameEn: string;
  nameZh: string | null;
  descriptionEn: string;
  descriptionZh: string | null;
  category: string;
  keywords: string[];
  icon: string;
  capabilities?: string[];
  entry: string;
  uiMode?: 'text' | 'declarative' | 'iframe';
}

// ============================================================================
// Plugin Permissions
// ============================================================================

export interface PluginPermissions {
  uiFeedback: boolean;
  uiDialog: boolean;
  uiFilePicker: boolean;
  uiNavigation: boolean;
  fsRead: string[];
  fsWrite: string[];
  http: string[];
  configRead: boolean;
  configWrite: boolean;
  envRead: boolean;
  pkgSearch: boolean;
  pkgInstall: boolean;
  clipboard: boolean;
  notification: boolean;
  processExec: boolean;
  downloadRead?: boolean;
  downloadWrite?: boolean;
  gitRead?: boolean;
  gitWrite?: boolean;
  healthRead?: boolean;
  profilesRead?: boolean;
  profilesWrite?: boolean;
  cacheRead?: boolean;
  cacheWrite?: boolean;
  shellRead?: boolean;
  wslRead?: boolean;
  launch?: boolean;
}

export interface PluginPermissionState {
  declared: PluginPermissions;
  granted: string[];
  denied: string[];
}

export type PluginPermissionMode = 'compat' | 'strict';

// ============================================================================
// Plugin Signature / Publisher Trust
// ============================================================================

/** Ed25519 signature enforcement policy (from `plugin.signature_enforcement`). */
export type PluginSignatureEnforcementMode = 'off' | 'warn' | 'strict';

/** Result of evaluating a plugin artifact's Ed25519 signature. */
export type PluginSignatureStatus =
  | 'firstParty'
  | 'trustedPublisher'
  | 'unsigned'
  | 'untrustedPublisher'
  | 'signatureInvalid';

/** A publisher key the user trusts to sign third-party plugins. */
export interface TrustedPublisher {
  keyId: string;
  publicKeyHex: string;
  label: string;
  addedAt: string;
  revoked: boolean;
}

// ============================================================================
// Plugin Info (from registry)
// ============================================================================

export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  description: string;
  normalizedDescription?: string | null;
  descriptionFallbackNeeded?: boolean;
  authors: string[];
  toolCount: number;
  // Card-level, bounded preview metadata derived from full tool inventory.
  toolPreviews?: PluginToolPreview[];
  // Total discoverable tool count used for overflow semantics in preview UI.
  toolPreviewCount?: number;
  // Indicates whether toolPreviewCount exceeds toolPreviews.length.
  hasMoreToolPreviews?: boolean;
  // True while tool inventory hydration is still in progress for this plugin.
  toolPreviewLoading?: boolean;
  enabled: boolean;
  installedAt: string;
  updatedAt: string | null;
  updateUrl: string | null;
  toolContractVersion?: string;
  compatibility?: ToolCompatibility;
  source: PluginSource;
  builtinCandidate: boolean;
  builtinSyncStatus: string | null;
  builtinSyncMessage: string | null;
  pluginPoints?: PluginPointInventoryEntry[];
  deprecationWarnings?: PluginDeprecationNotice[];
  sdkCapabilityCoverage?: PluginSdkCapabilityCoverage[];
  marketplaceAcquisition?: PluginMarketplaceAcquisitionRecord;
}

export interface PluginUpdateInfo {
  pluginId: string;
  currentVersion: string;
  latestVersion: string;
  downloadUrl: string;
  changelog: string | null;
}

export type PluginMarketplaceActionType = "install" | "update";

export type PluginMarketplaceActionPhase =
  | "preparing"
  | "downloading"
  | "verifying"
  | "installing"
  | "completed"
  | "failed";

export type PluginMarketplaceActionErrorCategory =
  | "compatibility_blocked"
  | "source_unavailable"
  | "validation_failed"
  | "install_execution_failed";

export interface PluginMarketplaceActionError {
  category: PluginMarketplaceActionErrorCategory;
  message: string;
  retryable: boolean;
}

export interface PluginMarketplaceActionResult {
  ok: boolean;
  action: PluginMarketplaceActionType;
  pluginId: string | null;
  phase?: PluginMarketplaceActionPhase;
  downloadTaskId?: string | null;
  error: PluginMarketplaceActionError | null;
}

export type PluginMarketplaceAcquisitionOutcome = 'succeeded' | 'failed';

export interface PluginMarketplaceAcquisitionRecord {
  pluginId: string;
  listingId: string;
  storeId: string;
  toolId: string | null;
  action: PluginMarketplaceActionType;
  phase: PluginMarketplaceActionPhase;
  outcome: PluginMarketplaceAcquisitionOutcome;
  downloadTaskId: string | null;
  sourceLabel: string | null;
  message: string | null;
  timestamp: number;
}

export interface PluginHealth {
  consecutiveFailures: number;
  totalCalls: number;
  failedCalls: number;
  totalDurationMs: number;
  lastError: string | null;
  autoDisabled: boolean;
}

/** Derived, display-oriented health rollup for a plugin. */
export type PluginHealthStatus = 'good' | 'warning' | 'critical';

export interface PluginDeprecationNotice {
  code: string;
  message: string;
  guidance: string;
  severity: 'warning' | 'critical';
}

export interface PluginCapabilityAuditRecord {
  pluginId: string;
  toolEntry: string;
  permission: string;
  capability: string;
  allowed: boolean;
  timestamp: string;
  reason: string | null;
}

export type PluginSdkUsagePathType =
  | 'builtin-plugin'
  | 'official-example'
  | 'scaffold-workflow';

export type PluginSdkUsageSurface = 'runtime' | 'ink-authoring';
export type PluginSdkUsageCoverage = 'reference' | 'builtin-primary';
export type PluginSdkWorkflowInteractionMode = NonNullable<PluginToolDeclaration['uiMode']>;

export interface PluginSdkUsagePath {
  type: PluginSdkUsagePathType;
  surface: PluginSdkUsageSurface;
  coverage: PluginSdkUsageCoverage;
  path: string;
  pluginId?: string;
  toolId?: string;
  displayName?: string;
  launchCommand?: string;
  entrypoints: string[];
  requiredPermissions: string[];
  interactionMode?: PluginSdkWorkflowInteractionMode;
  discoverable?: boolean;
  localPrerequisites?: string[];
  pluginPointIds?: string[];
  workflowIntents?: string[];
}

export interface PluginSdkCapabilityCoverage {
  capabilityId: string;
  permissionGuidance: string[];
  hostPrerequisites: string[];
  usagePaths: PluginSdkUsagePath[];
  requiredPermissions: string[];
  recoveryActions: string[];
  desktopOnly: boolean;
  status: 'covered' | 'warning' | 'blocked';
  reason: string | null;
  missingPermissions: string[];
  preferredWorkflow?: PluginSdkUsagePath;
}

export interface PluginSettingDeclaration {
  id: string;
  type: 'string' | 'number' | 'boolean' | 'select';
  labelEn: string;
  labelZh: string | null;
  descriptionEn: string | null;
  descriptionZh: string | null;
  default: unknown;
  required: boolean;
  min: number | null;
  max: number | null;
  options: PluginSettingOption[];
}

export interface PluginSettingOption {
  value: string;
  labelEn: string;
  labelZh: string | null;
}

export type PluginSource =
  | { type: 'local'; path: string }
  | { type: 'url'; url: string }
  | { type: 'store'; storeId: string }
  | { type: 'builtIn' };

// ============================================================================
// Plugin Tool Info (unified tool from plugins)
// ============================================================================

export interface PluginToolInfo {
  pluginId: string;
  pluginName: string;
  toolId: string;
  nameEn: string;
  normalizedName?: string;
  nameZh: string | null;
  descriptionEn: string;
  normalizedDescription?: string | null;
  descriptionFallbackNeeded?: boolean;
  descriptionZh: string | null;
  category: string;
  keywords: string[];
  icon: string;
  entry: string;
  uiMode: string;
  origin?: ToolOrigin;
  contractVersion?: string;
  capabilityDeclarations?: string[];
  compatibility?: ToolCompatibility;
  pluginPointId?: string | null;
  discoverable?: boolean;
  exclusionReason?: string | null;
  deprecationWarnings?: PluginDeprecationNotice[];
  sdkCapabilityCoverage?: PluginSdkCapabilityCoverage[];
  /** Manifest-declared input content types (smart-detect + send-to targeting). */
  acceptedDataTypes?: string[];
  /** Manifest-declared primary output content type. */
  producesDataType?: string | null;
}

export interface PluginToolPreview {
  toolId: string;
  name: string;
  description: string | null;
  // True when preview description is missing and UI should render fallback copy.
  descriptionFallbackNeeded: boolean;
  entry: string;
  uiMode: string;
}

// ============================================================================
// Plugin UI Config
// ============================================================================

export interface PluginUiConfig {
  entry: string;
  width: number;
  height: number;
  resizable: boolean;
}

export interface PluginUiEntry {
  html: string;
  pluginId: string;
  permissions: string[];
  /** Preferred width in pixels (from the plugin manifest `[ui]` config). */
  width: number;
  /** Preferred height in pixels. */
  height: number;
  /** Whether the embedded view may be resized by the user. */
  resizable: boolean;
}

// ============================================================================
// Plugin UI Effects (host -> frontend, via the `plugin-ui-effect` Tauri event)
// ============================================================================

/**
 * UI effect kinds the host pushes through the `plugin-ui-effect` event channel.
 * Only `toast` and `navigate` are emitted this way; other `ui.*` requests resolve
 * synchronously through the WASM host-function return value.
 */
export type PluginUiEffectKind = 'toast' | 'navigate';

export interface PluginUiEffectEvent {
  pluginId: string;
  functionName: string;
  effect: PluginUiEffectKind;
  correlationId?: string | null;
  payload: Record<string, unknown>;
}

// ============================================================================
// Scaffold & Validation
// ============================================================================

export type PluginLanguage = 'rust' | 'javascript' | 'typescript';
export type ScaffoldLifecycleProfile = 'external' | 'builtin';

export type ScaffoldContractTemplate = 'minimal' | 'advanced';
export type ScaffoldSchemaPreset = 'basic-form' | 'multi-step-flow' | 'repeatable-collection';

export interface ScaffoldTemplateOptions {
  includeUnifiedContractSamples?: boolean;
  contractTemplate?: ScaffoldContractTemplate;
  schemaPreset?: ScaffoldSchemaPreset;
  includeValidationGuidance?: boolean;
  includeStarterTests?: boolean;
  includeInkCompanion?: boolean;
}

export interface ScaffoldPermissions {
  uiFeedback: boolean;
  uiDialog: boolean;
  uiFilePicker: boolean;
  uiNavigation: boolean;
  configRead: boolean;
  envRead: boolean;
  pkgSearch: boolean;
  clipboard: boolean;
  notification: boolean;
  http: string[];
  fsRead: boolean;
  fsWrite: boolean;
  processExec: boolean;
}

export interface ScaffoldConfig {
  name: string;
  id: string;
  description: string;
  author: string;
  outputDir: string;
  license?: string;
  repository?: string;
  homepage?: string;
  lifecycleProfile?: ScaffoldLifecycleProfile;
  language: PluginLanguage;
  permissions: ScaffoldPermissions;
  includeCi?: boolean;
  includeVscode?: boolean;
  additionalKeywords?: string[];
  extensionPoints?: string[];
  templateOptions?: ScaffoldTemplateOptions;
}

export interface ScaffoldHandoff {
  profile: ScaffoldLifecycleProfile;
  artifactPath: string;
  buildCommands: string[];
  nextSteps: string[];
  importPath?: string;
  importRequiresBuild: boolean;
  lifecycleManifestPath: string;
  builtinCatalogPath?: string;
  builtinChecksumCommand?: string;
  builtinValidationCommand?: string;
}

export interface ScaffoldResult {
  pluginDir: string;
  filesCreated: string[];
  lifecycleProfile: ScaffoldLifecycleProfile;
  handoff: ScaffoldHandoff;
}

export interface ScaffoldOpenResult {
  openedWith: 'vscode' | 'folder';
  fallbackUsed: boolean;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  canImport: boolean;
  buildRequired: boolean;
  missingArtifactPath?: string;
  errors: string[];
  warnings: string[];
}
