/**
 * Toolbox runtime domain types.
 *
 * These are reusable / serialized domain types that were previously declared
 * inline inside `lib/stores/toolbox.ts`, `hooks/toolbox/*`, and `lib/toolbox/*`
 * — which inverted the dependency direction (lib/hooks/components importing
 * domain types FROM a store). They now live here in `types/` per the project's
 * "all domain types live in types/" rule; the original modules re-export them
 * for backward compatibility.
 */

import type {
  ToolDataType,
  ToolDefinitionWithMeta,
  ToolExecutionError,
  ToolProgressPhase,
  ToolSuggestion,
} from '@/types/toolbox';
import type { ToolCompatibility, ToolContractMetadata } from '@/types/tool-contract';
import type {
  PluginDeprecationNotice,
  PluginSdkCapabilityCoverage,
  PluginToolInfo,
} from '@/types/plugin';
import type { PluginHealthStatus } from '@/types/plugin';

// ============================================================================
// Store domain types (relocated from lib/stores/toolbox.ts)
// ============================================================================

/** A recently-opened tool with the timestamp of its most recent use. */
export interface RecentToolEntry {
  id: string;
  ts: number;
}

/** The AND-ed chip filter applied on top of the category filter. */
export type ToolboxChipFilter = 'all' | 'new' | 'beta' | 'builtin' | 'plugin';

export type ToolPreferencePrimitive = string | number | boolean | null;
export type ToolPreferenceRecord = Record<string, ToolPreferencePrimitive>;
type WidenPrimitive<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T;
export type ToolPreferenceShape<T extends ToolPreferenceRecord> = {
  [K in keyof T]: WidenPrimitive<T[K]>;
};

// ============================================================================
// Unified tool view-model (relocated from hooks/toolbox/use-toolbox.ts)
// ============================================================================

/** Unified tool item that can be either a built-in tool or a plugin tool. */
export interface UnifiedTool {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  keywords: string[];
  isBuiltIn: boolean;
  isNew: boolean;
  isBeta: boolean;
  /** True when the tool needs the desktop (Tauri) runtime; on web hosts it
   *  stays listed with a badge and opens to recovery guidance instead. */
  desktopOnly?: boolean;
  /** Input content types (smart-detect + forward-target match). Production always
   *  populates an array (plugins default to []); consumers treat undefined as []. */
  acceptedDataTypes?: ToolDataType[];
  /** Primary output content type (forward-source match / chaining). */
  producesDataType?: ToolDataType;
  /** Host hint: debounced live recompute vs explicit run. */
  execution?: 'live' | 'manual';
  /** One-click "Load example" payload (language-neutral data). */
  sampleInput?: string;
  /** Tool ids to pin first in the "Send output to..." menu. */
  suggestedNext?: string[];
  /** Exempt output from I/O history by default. */
  sensitiveOutput?: boolean;
  contractMetadata?: ToolContractMetadata;
  compatibility?: ToolCompatibility;
  pluginHealthStatus?: PluginHealthStatus;
  deprecationWarnings?: PluginDeprecationNotice[];
  sdkCapabilityCoverage?: PluginSdkCapabilityCoverage[];
  /** Only for built-in tools */
  builtInDef?: ToolDefinitionWithMeta;
  /** Only for plugin tools */
  pluginTool?: PluginToolInfo;
}

export interface ExcludedToolDiagnostic {
  toolId: string;
  pluginId: string;
  name: string;
  reason: string;
}

// ============================================================================
// Tool-detail runtime (relocated from lib/toolbox/tool-detail-runtime.ts)
// ============================================================================

/** Subset of UnifiedTool the tool-detail runtime resolves to. */
export type ToolDetailRuntimeTool = Pick<
  UnifiedTool,
  | 'id'
  | 'name'
  | 'description'
  | 'icon'
  | 'category'
  | 'keywords'
  | 'isBuiltIn'
  | 'isNew'
  | 'isBeta'
  | 'builtInDef'
  | 'pluginTool'
  | 'deprecationWarnings'
>;

export interface ToolDetailRecoveryState {
  kind: 'blocked' | 'unsupported' | 'unknown';
  title: string;
  description: string;
  manageHref?: string;
  marketHref?: string | null;
}

export interface ToolDetailRuntimeContext {
  tool?: ToolDetailRuntimeTool;
  canonicalToolId: string | null;
  recoveryState: ToolDetailRecoveryState | null;
}

// ============================================================================
// Import / export config payload (relocated from lib/toolbox/import-export-schema.ts)
// ============================================================================

export const TOOLBOX_CONFIG_PAYLOAD_VERSION = 2 as const;

/** Portable toolbox configuration for cross-device sync. */
export interface ToolboxConfigPayload {
  version: typeof TOOLBOX_CONFIG_PAYLOAD_VERSION;
  exportedAt: string;
  favorites?: string[];
  recentTools?: RecentToolEntry[];
  toolPreferences?: Record<string, ToolPreferenceRecord>;
  viewMode?: 'grid' | 'list';
}

export type ToolboxConfigSectionKey =
  | 'favorites'
  | 'recentTools'
  | 'toolPreferences'
  | 'viewMode';

export type ToolboxConfigSectionSelection = Record<ToolboxConfigSectionKey, boolean>;

export type ValidateResult =
  | { ok: true; data: ToolboxConfigPayload }
  | { ok: false; errors: string[] };

/** Summary of what a payload would change, for the import preview UI. */
export interface ToolboxPayloadSectionSummary {
  key: ToolboxConfigSectionKey;
  present: boolean;
  itemCount: number | null;
}

/** Result of parsing/reading an import file: validated payload or errors. */
export interface ImportFileResult {
  ok: boolean;
  payload?: ToolboxConfigPayload;
  errors?: string[];
}

// ============================================================================
// Tool progress (relocated from hooks/toolbox/use-tool-progress.ts)
// ============================================================================

export interface ToolProgressState {
  phase: ToolProgressPhase | null;
  progress: number | null;
  message: string | null;
  error: ToolExecutionError | null;
}

// ============================================================================
// Cross-tool input forwarding + deep-link prefill (P1)
// ============================================================================

/**
 * An ephemeral input payload handed to a tool either by a deep link
 * (`/toolbox/[toolId]?input=...`) or by another tool's "Send output to..."
 * action. Consumed once by the target tool's ToolShell on mount, then cleared.
 * NOT persisted (session-only) — stale forwarded input must never rehydrate.
 */
export interface PendingToolInput {
  /** Unified target tool id, e.g. `builtin:json-formatter` or `plugin:p:t`. */
  targetToolId: string;
  /** The raw input text to inject into the target tool. */
  payload: string;
  /** Best-effort content type of the payload (for the target's affordances). */
  dataType?: ToolDataType;
  /** Unified id of the tool the payload came from, or null for deep links. */
  sourceToolId: string | null;
  /** Optional option overrides (maps to deep-link `?opt=` params). */
  options?: Record<string, string>;
  ts: number;
}

// ============================================================================
// ToolShell runtime contract (P1)
// ============================================================================

/** Options a built-in tool passes to {@link useToolIO} to opt into the shell. */
export interface UseToolIOOptions {
  /** Called when the shell injects input (deep-link / send-to / history restore / sample). */
  onInject?: (text: string) => void;
  /** Returns the tool's current primary output (for "send to..." + history capture). */
  getOutput?: () => string;
}

/** The ToolShell context value consumed by `useToolIO`. */
export interface ToolShellApi {
  /** Unified id of the hosted tool, e.g. `builtin:json-formatter`. */
  toolId: string;
  /** Language-neutral sample payload, if the tool declares one. */
  sampleInput?: string;
  /** Register/clear the tool's input-injection handler. */
  registerInject: (fn: ((text: string) => void) | null) => void;
  /** Register/clear the tool's output getter. */
  registerGetOutput: (fn: (() => string) | null) => void;
}

// ============================================================================
// Per-tool I/O history (P1)
// ============================================================================

/** A single recorded input/output snapshot for a tool, newest-first per tool. */
export interface ToolHistoryEntry {
  id: string;
  /** Unified tool id this entry belongs to. */
  toolId: string;
  ts: number;
  input?: string;
  output: string;
  /** Short human-readable label for the history list. */
  summary: string;
  /** True when input/output were truncated to the per-entry char cap. */
  truncated?: boolean;
}

// ============================================================================
// Clipboard smart-detection (opt-in, focus-triggered)
// ============================================================================

/** A clipboard payload with the tools suggested for it. */
export interface ClipboardDetectSuggestion {
  /** The (trimmed) clipboard text the suggestions apply to. */
  payload: string;
  suggestions: ToolSuggestion[];
}

// ============================================================================
// Chip-filter UI key (relocated from components/toolbox/toolbox-chip-filter.tsx)
// ============================================================================

/**
 * The full set of chips rendered in the chip-filter row. It is the union of the
 * category-driven specials (all/favorites/recent/most-used) and the chip-driven
 * filters ({@link ToolboxChipFilter} minus `all`'s overlap). `ToolboxChipFilter`
 * is the subset that maps onto the AND-ed chip filter state.
 */
export type ToolboxChipKey =
  | 'all'
  | 'favorites'
  | 'recent'
  | 'most-used'
  | 'new'
  | 'beta'
  | 'builtin'
  | 'plugin';
