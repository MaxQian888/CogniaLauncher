import {
  sanitizeRecentTools,
  sanitizeStringArray,
  sanitizeToolPreferencesMap,
  sanitizeViewMode,
  useToolboxStore,
} from '@/lib/stores/toolbox';
import {
  TOOLBOX_CONFIG_PAYLOAD_VERSION,
  type ToolboxConfigPayload,
  type ToolboxConfigSectionKey,
  type ToolboxConfigSectionSelection,
  type ToolboxPayloadSectionSummary,
  type ValidateResult,
} from '@/types/toolbox-runtime';

// Payload types + version now live in types/toolbox-runtime.ts; re-exported here
// so existing `@/lib/toolbox/import-export-schema` import sites keep working.
export {
  TOOLBOX_CONFIG_PAYLOAD_VERSION,
  type ToolboxConfigPayload,
  type ToolboxConfigSectionKey,
  type ToolboxConfigSectionSelection,
  type ToolboxPayloadSectionSummary,
  type ValidateResult,
};

export const TOOLBOX_CONFIG_SECTIONS: ToolboxConfigSectionKey[] = [
  'favorites',
  'recentTools',
  'toolPreferences',
  'viewMode',
];

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validate (and sanitize) an untrusted JSON value into a ToolboxConfigPayload.
 * Unknown keys are dropped; malformed sections produce errors instead of
 * silently importing garbage.
 */
export function validateToolboxPayload(json: unknown): ValidateResult {
  const errors: string[] = [];

  if (!isObjectRecord(json)) {
    return { ok: false, errors: ['payload must be a JSON object'] };
  }

  if (json.version !== TOOLBOX_CONFIG_PAYLOAD_VERSION) {
    errors.push(`unsupported payload version: ${String(json.version)}`);
  }
  if (typeof json.exportedAt !== 'string' || Number.isNaN(Date.parse(json.exportedAt))) {
    errors.push('exportedAt must be an ISO 8601 date string');
  }

  if (json.favorites !== undefined && !Array.isArray(json.favorites)) {
    errors.push('favorites must be an array of tool ids');
  }
  if (json.recentTools !== undefined && !Array.isArray(json.recentTools)) {
    errors.push('recentTools must be an array');
  }
  if (json.toolPreferences !== undefined && !isObjectRecord(json.toolPreferences)) {
    errors.push('toolPreferences must be an object map');
  }
  if (
    json.viewMode !== undefined &&
    json.viewMode !== 'grid' &&
    json.viewMode !== 'list'
  ) {
    errors.push('viewMode must be "grid" or "list"');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const data: ToolboxConfigPayload = {
    version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
    exportedAt: json.exportedAt as string,
  };
  if (json.favorites !== undefined) {
    data.favorites = sanitizeStringArray(json.favorites);
  }
  if (json.recentTools !== undefined) {
    data.recentTools = sanitizeRecentTools(json.recentTools);
  }
  if (json.toolPreferences !== undefined) {
    data.toolPreferences = sanitizeToolPreferencesMap(json.toolPreferences);
  }
  if (json.viewMode !== undefined) {
    data.viewMode = sanitizeViewMode(json.viewMode);
  }

  return { ok: true, data };
}

export function summarizeToolboxPayload(
  payload: ToolboxConfigPayload,
): ToolboxPayloadSectionSummary[] {
  return [
    {
      key: 'favorites',
      present: payload.favorites !== undefined,
      itemCount: payload.favorites?.length ?? null,
    },
    {
      key: 'recentTools',
      present: payload.recentTools !== undefined,
      itemCount: payload.recentTools?.length ?? null,
    },
    {
      key: 'toolPreferences',
      present: payload.toolPreferences !== undefined,
      itemCount: payload.toolPreferences ? Object.keys(payload.toolPreferences).length : null,
    },
    {
      key: 'viewMode',
      present: payload.viewMode !== undefined,
      itemCount: null,
    },
  ];
}

/**
 * Apply selected sections of a validated payload onto the live store.
 * Returns the number of sections applied.
 */
export function applyToolboxPayload(
  payload: ToolboxConfigPayload,
  sections: ToolboxConfigSectionSelection,
): number {
  const store = useToolboxStore.getState();
  let applied = 0;

  if (sections.favorites && payload.favorites !== undefined) {
    store.replaceFavorites(payload.favorites);
    applied += 1;
  }
  if (sections.recentTools && payload.recentTools !== undefined) {
    store.replaceRecentTools(payload.recentTools);
    applied += 1;
  }
  if (sections.toolPreferences && payload.toolPreferences !== undefined) {
    store.replaceToolPreferences(payload.toolPreferences);
    applied += 1;
  }
  if (sections.viewMode && payload.viewMode !== undefined) {
    store.setViewMode(payload.viewMode);
    applied += 1;
  }

  return applied;
}

/** Build an export payload from the live store, scoped to selected sections. */
export function buildToolboxPayload(
  sections: ToolboxConfigSectionSelection,
  exportedAt: string,
): ToolboxConfigPayload {
  const state = useToolboxStore.getState();
  const payload: ToolboxConfigPayload = {
    version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
    exportedAt,
  };
  if (sections.favorites) payload.favorites = [...state.favorites];
  if (sections.recentTools) payload.recentTools = state.recentTools.map((e) => ({ ...e }));
  if (sections.toolPreferences) {
    payload.toolPreferences = Object.fromEntries(
      Object.entries(state.toolPreferences).map(([k, v]) => [k, { ...v }]),
    );
  }
  if (sections.viewMode) payload.viewMode = state.viewMode;
  return payload;
}
