import type { SettingsSection } from "@/lib/constants/settings-registry";
import type { AppSettings } from "@/types/settings";
import { getAffectedSections, SETTINGS_SECTION_IDS } from "@/lib/settings/section-utils";
import {
  DEFAULT_SIDEBAR_ITEM_ORDER,
  normalizeSidebarItemOrder,
} from "@/lib/sidebar/order";

export interface SettingsImportPayloadV1 {
  version?: "1.0";
  settings: Record<string, string>;
  appSettings?: unknown;
  appearancePresets?: unknown;
  appearanceActivePresetId?: unknown;
}

export interface SettingsImportPayloadV2 {
  version: "2.0";
  backendConfig: string;
  appSettings?: unknown;
  appearancePresets?: unknown;
  appearanceActivePresetId?: unknown;
}

/**
 * Unified v3 envelope: `settings` is the cross-mode lowest common denominator
 * (always present, importable everywhere); `backendConfig` carries the full
 * backend TOML on desktop exports and degrades to a warning on web imports.
 */
export interface SettingsImportPayloadV3 {
  version: "3.0";
  exportedAt?: string;
  settings: Record<string, string>;
  backendConfig?: string;
  appSettings?: unknown;
  appearancePresets?: unknown;
  appearanceActivePresetId?: unknown;
}

export type SettingsImportPayload =
  | SettingsImportPayloadV1
  | SettingsImportPayloadV2
  | SettingsImportPayloadV3;

export interface ImportValidationIssue {
  code:
    | "json_parse_failed"
    | "invalid_root"
    | "unsupported_version"
    | "desktop_required"
    | "invalid_settings_shape"
    | "invalid_setting_value"
    | "backend_config_skipped";
  message: string;
}

export interface ImportValidationResult {
  valid: boolean;
  payload?: SettingsImportPayload;
  issues: ImportValidationIssue[];
  /** Non-fatal degradations (e.g. backendConfig skipped on web). */
  warnings?: ImportValidationIssue[];
}

export interface ImportDiffSummary {
  changedKeys: string[];
  affectedSections: SettingsSection[];
  /** True when the payload carries a backendConfig this runtime cannot apply. */
  skippedBackendConfig: boolean;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateV1Settings(
  settings: Record<string, unknown>,
): ImportValidationIssue[] {
  const issues: ImportValidationIssue[] = [];
  for (const [key, value] of Object.entries(settings)) {
    if (typeof value !== "string") {
      issues.push({
        code: "invalid_setting_value",
        message: `Setting "${key}" must be a string`,
      });
    }
  }
  return issues;
}

export function validateImportPayload(
  content: string,
  options?: { isTauri: boolean },
): ImportValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return {
      valid: false,
      issues: [{ code: "json_parse_failed", message: "Invalid JSON payload" }],
    };
  }

  if (!isObject(parsed)) {
    return {
      valid: false,
      issues: [{ code: "invalid_root", message: "Import payload must be an object" }],
    };
  }

  if (parsed.version === "3.0") {
    if (!isObject(parsed.settings)) {
      return {
        valid: false,
        issues: [{
          code: "invalid_settings_shape",
          message: "v3.0 import must include a settings object",
        }],
      };
    }

    const settingsIssues = validateV1Settings(parsed.settings);
    if (settingsIssues.length > 0) {
      return { valid: false, issues: settingsIssues };
    }

    if (
      parsed.backendConfig !== undefined &&
      typeof parsed.backendConfig !== "string"
    ) {
      return {
        valid: false,
        issues: [{
          code: "invalid_settings_shape",
          message: "v3.0 backendConfig must be a string when present",
        }],
      };
    }

    const warnings: ImportValidationIssue[] = [];
    if (
      typeof parsed.backendConfig === "string" &&
      parsed.backendConfig.length > 0 &&
      !options?.isTauri
    ) {
      // Degraded import: the flat settings still apply; the TOML cannot.
      warnings.push({
        code: "backend_config_skipped",
        message:
          "Backend TOML config is included but can only be applied in desktop mode; flat settings will be applied instead",
      });
    }

    const settings = Object.fromEntries(
      Object.entries(parsed.settings).map(([key, value]) => [key, value as string]),
    );

    return {
      valid: true,
      payload: {
        version: "3.0",
        exportedAt:
          typeof parsed.exportedAt === "string" ? parsed.exportedAt : undefined,
        settings,
        backendConfig:
          typeof parsed.backendConfig === "string" ? parsed.backendConfig : undefined,
        appSettings: parsed.appSettings,
        appearancePresets: parsed.appearancePresets,
        appearanceActivePresetId: parsed.appearanceActivePresetId,
      },
      issues: [],
      warnings,
    };
  }

  if (parsed.version === "2.0") {
    if (typeof parsed.backendConfig !== "string" || parsed.backendConfig.length === 0) {
      return {
        valid: false,
        issues: [{
          code: "invalid_settings_shape",
          message: "v2.0 import requires non-empty backendConfig",
        }],
      };
    }

    if (!options?.isTauri) {
      return {
        valid: false,
        issues: [{
          code: "desktop_required",
          message: "v2.0 import is only supported in desktop mode",
        }],
      };
    }

    return {
      valid: true,
      payload: {
        version: "2.0",
        backendConfig: parsed.backendConfig,
        appSettings: parsed.appSettings,
        appearancePresets: parsed.appearancePresets,
        appearanceActivePresetId: parsed.appearanceActivePresetId,
      },
      issues: [],
    };
  }

  const rawVersion = parsed.version;
  if (rawVersion && rawVersion !== "1.0") {
    return {
      valid: false,
      issues: [{
        code: "unsupported_version",
        message: `Unsupported import version "${String(rawVersion)}"`,
      }],
    };
  }

  if (!isObject(parsed.settings)) {
    return {
      valid: false,
      issues: [{
        code: "invalid_settings_shape",
        message: "Import payload must include a settings object",
      }],
    };
  }

  const validationIssues = validateV1Settings(parsed.settings);
  if (validationIssues.length > 0) {
    return {
      valid: false,
      issues: validationIssues,
    };
  }

  const settings = Object.fromEntries(
    Object.entries(parsed.settings).map(([key, value]) => [key, value as string]),
  );

  return {
    valid: true,
    payload: {
      version: "1.0",
      settings,
      appSettings: parsed.appSettings,
      appearancePresets: parsed.appearancePresets,
      appearanceActivePresetId: parsed.appearanceActivePresetId,
    },
    issues: [],
  };
}

/**
 * Normalize an untrusted imported appSettings blob into a Partial<AppSettings>,
 * keeping only well-typed known fields. Returns null for non-objects.
 */
export function normalizeImportedAppSettings(
  value: unknown,
): Partial<AppSettings> | null {
  if (!value || typeof value !== "object") return null;

  const raw = value as Record<string, unknown>;
  const normalized: Partial<AppSettings> = {};

  if (typeof raw.checkUpdatesOnStart === "boolean")
    normalized.checkUpdatesOnStart = raw.checkUpdatesOnStart;
  if (typeof raw.autoInstallUpdates === "boolean")
    normalized.autoInstallUpdates = raw.autoInstallUpdates;
  if (typeof raw.notifyOnUpdates === "boolean")
    normalized.notifyOnUpdates = raw.notifyOnUpdates;
  if (
    raw.updateSourceMode === "official" ||
    raw.updateSourceMode === "mirror" ||
    raw.updateSourceMode === "custom"
  ) {
    normalized.updateSourceMode = raw.updateSourceMode;
  }
  if (Array.isArray(raw.updateCustomEndpoints)) {
    normalized.updateCustomEndpoints = raw.updateCustomEndpoints.filter(
      (value): value is string => typeof value === "string",
    );
  }
  if (typeof raw.updateFallbackToOfficial === "boolean") {
    normalized.updateFallbackToOfficial = raw.updateFallbackToOfficial;
  }
  if (typeof raw.minimizeToTray === "boolean")
    normalized.minimizeToTray = raw.minimizeToTray;
  if (typeof raw.startMinimized === "boolean")
    normalized.startMinimized = raw.startMinimized;
  if (typeof raw.autostart === "boolean")
    normalized.autostart = raw.autostart;
  if (
    raw.trayClickBehavior === "toggle_window" ||
    raw.trayClickBehavior === "show_menu" ||
    raw.trayClickBehavior === "check_updates" ||
    raw.trayClickBehavior === "quick_action" ||
    raw.trayClickBehavior === "do_nothing"
  ) {
    normalized.trayClickBehavior = raw.trayClickBehavior;
  }
  if (typeof raw.showNotifications === "boolean")
    normalized.showNotifications = raw.showNotifications;
  if (
    raw.trayNotificationLevel === "all" ||
    raw.trayNotificationLevel === "important_only" ||
    raw.trayNotificationLevel === "none"
  ) {
    normalized.trayNotificationLevel = raw.trayNotificationLevel;
  }

  if (Array.isArray(raw.sidebarItemOrder)) {
    const rawOrder = raw.sidebarItemOrder.filter(
      (item): item is string => typeof item === "string",
    );
    normalized.sidebarItemOrder = normalizeSidebarItemOrder(
      rawOrder.length > 0 ? rawOrder : DEFAULT_SIDEBAR_ITEM_ORDER,
    );
  }

  return normalized;
}

function diffSettingsAgainstBaseline(
  settings: Record<string, string>,
  baseline: Record<string, string>,
): string[] {
  return Object.entries(settings)
    .filter(([key, value]) => (baseline[key] ?? "") !== value)
    .map(([key]) => key)
    .sort();
}

const ALL_NON_SYSTEM_SECTIONS = (): SettingsSection[] =>
  SETTINGS_SECTION_IDS.filter((sectionId) => sectionId !== "system");

export function buildImportDiffSummary(
  payload: SettingsImportPayload,
  baseline: Record<string, string>,
  options?: { isTauri: boolean },
): ImportDiffSummary {
  if ("version" in payload && payload.version === "2.0") {
    return {
      changedKeys: [],
      affectedSections: ALL_NON_SYSTEM_SECTIONS(),
      skippedBackendConfig: false,
    };
  }

  if ("version" in payload && payload.version === "3.0") {
    const hasBackendConfig =
      typeof payload.backendConfig === "string" && payload.backendConfig.length > 0;
    const appliesBackendConfig = hasBackendConfig && Boolean(options?.isTauri);
    const changedKeys = diffSettingsAgainstBaseline(payload.settings, baseline);

    return {
      changedKeys,
      // A full TOML import replaces everything; otherwise only the flat
      // settings diff applies.
      affectedSections: appliesBackendConfig
        ? ALL_NON_SYSTEM_SECTIONS()
        : getAffectedSections(changedKeys),
      skippedBackendConfig: hasBackendConfig && !appliesBackendConfig,
    };
  }

  const changedKeys = diffSettingsAgainstBaseline(payload.settings, baseline);

  return {
    changedKeys,
    affectedSections: getAffectedSections(changedKeys),
    skippedBackendConfig: false,
  };
}
