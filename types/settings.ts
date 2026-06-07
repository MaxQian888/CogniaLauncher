/**
 * Settings-related type definitions
 *
 * Canonical home for all settings-domain types, shared across components,
 * hooks, lib modules and the settings page. Original modules
 * (lib/constants/settings-registry.ts, lib/stores/settings.ts,
 * components/settings/sections/types.ts) re-export from here so existing
 * import paths keep working.
 */
import type { EnvVarScope, TrayClickBehavior, TrayNotificationLevel } from "@/types/tauri";
import type { SidebarItemId } from "@/lib/sidebar/order";
import type {
  ImportDiffSummary,
  SettingsImportPayload,
} from "@/lib/settings/import-validation";

/* -------------------------------------------------------------------------
 * Utility types
 * ---------------------------------------------------------------------- */

/** Generic translate function used throughout settings UI */
export type TranslateFunction = (
  key: string,
  params?: Record<string, string | number>,
) => string;

/** Validation rule for a settings field */
export interface ValidationRule {
  min?: number;
  max?: number;
  pattern?: RegExp;
  patternMessage?: string;
}

/** Validation status for path inputs */
export type ValidationStatus = "idle" | "validating" | "valid" | "warning" | "error";

/** Save progress tracking for batch config updates */
export interface SaveProgress {
  current: number;
  total: number;
}

/** Mirror preset configuration */
export interface MirrorPreset {
  labelKey: string;
  npm: string;
  pypi: string;
  crates: string;
  go: string;
}

/* -------------------------------------------------------------------------
 * Settings registry types (canonical; re-exported by settings-registry.ts)
 * ---------------------------------------------------------------------- */

export type SettingsSection =
  | "general"
  | "network"
  | "security"
  | "mirrors"
  | "appearance"
  | "updates"
  | "tray"
  | "envvar"
  | "paths"
  | "provider"
  | "backup"
  | "shortcuts"
  | "startup"
  | "system"
  | "onboarding";

/** Top-level groups used by the sidebar nav. Groups are display-only headers; sections still navigate. */
export type SettingsGroup = "core" | "interface" | "platform" | "advanced";

export type SettingType = "input" | "switch" | "select";

/** Badge-style metadata tags. 'advanced' / 'desktop' are derived from the
 *  legacy advanced / tauriOnly flags; 'experimental' is declared explicitly. */
export type SettingTag = "advanced" | "experimental" | "desktop";

/** A select option; labelKey resolves through i18n at render time. */
export interface SettingOption {
  value: string;
  labelKey: string;
}

/** Validation declaration for a setting. Same shape as ValidationRule —
 *  validateField() in settings-validation.ts stays the single authority;
 *  registry entries link to (not copy) those rules. */
export type SettingValidation = ValidationRule;

export interface SettingDefinition {
  /** Unique key matching the config key, e.g., 'general.parallel_downloads' */
  key: string;
  /** Optional DOM id used for focusing from search navigation */
  focusId?: string;
  /** Section this setting belongs to */
  section: SettingsSection;
  /** i18n key for the label */
  labelKey: string;
  /** i18n key for the description */
  descKey: string;
  /** Type of input control */
  type: SettingType;
  /** Additional search keywords (both English and Chinese) */
  keywords?: string[];
  /** Whether this is an advanced setting */
  advanced?: boolean;
  /** Whether this setting requires Tauri (desktop only) */
  tauriOnly?: boolean;
  /** Default value as a config string; populated from SETTINGS_DEFAULTS. */
  defaultValue?: string;
  /** HTML input type for type === 'input'; derived from validation when omitted. */
  inputType?: "text" | "number";
  /** Literal input placeholder (e.g. an example URL); not localized. */
  placeholder?: string;
  /** Options for type === 'select' rows rendered by the generic renderer. */
  options?: SettingOption[];
  /** Validation rules; linked from VALIDATION_RULES when omitted. */
  validation?: SettingValidation;
  /** Derived + declared metadata tags (see SettingTag). */
  tags?: SettingTag[];
  /** Related settings rendered as see-also navigation chips. */
  relatedKeys?: string[];
  /** 'custom' opts the row out of the generic renderer (default: auto). */
  render?: "auto" | "custom";
}

export interface SectionDefinition {
  id: SettingsSection;
  labelKey: string;
  descKey: string;
  icon: string;
  order: number;
  /** Top-level sidebar group this section belongs under. */
  group: SettingsGroup;
}

/** @deprecated Use SettingsGroup. Kept as alias for backward compatibility. */
export type SettingsSectionGroupId = SettingsGroup;

export interface SettingsSectionGroup {
  id: SettingsGroup;
  labelKey: string;
  sections: SettingsSection[];
}

/* -------------------------------------------------------------------------
 * App-level settings store types (canonical; re-exported by lib/stores/settings.ts)
 * ---------------------------------------------------------------------- */

export type UpdateSourceMode = "official" | "mirror" | "custom";

export interface AppSettings {
  checkUpdatesOnStart: boolean;
  autoInstallUpdates: boolean;
  notifyOnUpdates: boolean;
  updateSourceMode: UpdateSourceMode;
  updateCustomEndpoints: string[];
  updateFallbackToOfficial: boolean;
  /** Periodically check installed packages for updates in the background. */
  scheduledPackageChecks: boolean;
  /** Background package-check interval in minutes (15-1440). */
  packageCheckIntervalMinutes: number;
  /** Notify when the background check finds actionable package updates. */
  notifyPackageUpdates: boolean;
  minimizeToTray: boolean;
  startMinimized: boolean;
  autostart: boolean;
  trayClickBehavior: TrayClickBehavior;
  showNotifications: boolean;
  trayNotificationLevel: TrayNotificationLevel;
  envvarDefaultScope: EnvVarScope | "all";
  envvarAutoSnapshot: boolean;
  envvarMaskSensitive: boolean;
  /** Silently install project-pinned versions that are missing
   * (mirrors backend `env_management.auto_install_missing`). */
  autoInstallMissing: boolean;
  sidebarItemOrder: SidebarItemId[];
}

/* -------------------------------------------------------------------------
 * Defaults layer (consumed by hooks/settings/use-settings-defaults.ts and
 * the registry renderer)
 * ---------------------------------------------------------------------- */

/** Effective setting defaults: static fallback overlaid by backend values. */
export interface SettingsDefaults {
  /** Effective default for a config key, or undefined when unknown. */
  get(key: string): string | undefined;
  /** Full effective defaults map (static fallback overlaid by backend values). */
  all: Record<string, string>;
  /** Where the effective values come from: backend once the overlay landed. */
  source: "static" | "backend";
}

/* -------------------------------------------------------------------------
 * Section component prop contracts (canonical; re-exported by
 * components/settings/sections/types.ts)
 * ---------------------------------------------------------------------- */

/** Props that every section subcomponent receives for its CollapsibleSection chrome. */
export interface SectionChromeProps {
  collapsedSections: Set<SettingsSection>;
  sectionHasDraftState: (sectionId: SettingsSection) => boolean;
  handleSectionOpenChange: (sectionId: SettingsSection, open: boolean) => void;
  handleResetSection: (sectionId: SettingsSection) => void;
  t: TranslateFunction;
}

/** Common props for sections backed by config keys. */
export interface ConfigBackedSectionProps extends SectionChromeProps {
  localConfig: Record<string, string>;
  validationErrors: Record<string, string | null>;
  onChange: (key: string, value: string) => void;
  /** Saved baseline; enables per-row modified indicators in registry-driven sections. */
  originalConfig?: Record<string, string>;
  /** Runtime defaults overlay for registry-driven sections. */
  defaults?: SettingsDefaults;
  /** Per-row reset-to-default handler (drafts the default; still requires Save). */
  onResetToDefault?: (key: string) => void;
  /** See-also chip navigation handler. */
  onNavigateRelated?: (key: string) => void;
}

/* -------------------------------------------------------------------------
 * Draft / import-export orchestration types (used by the settings page and
 * its hooks)
 * ---------------------------------------------------------------------- */

/** Pending import payload plus its computed diff, awaiting user confirmation. */
export interface ImportPreviewState {
  payload: SettingsImportPayload;
  diff: ImportDiffSummary;
}

/** A single app-settings draft change mapped back to its config key/section. */
export type AppSettingsDraftDiff = {
  appKey: keyof AppSettings;
  configKey: string;
  value: string;
  section: SettingsSection;
};

/* -------------------------------------------------------------------------
 * Draft conflict resolution (baseline changed on disk while a draft is open)
 * ---------------------------------------------------------------------- */

/** One conflicting key: the user's draft value vs the new on-disk baseline. */
export interface ConfigConflictEntry {
  key: string;
  /** Owning section, when the key maps to one. */
  section?: SettingsSection;
  /** Registry label i18n key, when the key is a registered setting. */
  labelKey?: string;
  draftValue: string;
  baselineValue: string;
}

/** Per-key conflict resolution choice. */
export type ConflictResolution = "keep-mine" | "take-theirs";

/* -------------------------------------------------------------------------
 * Appearance types (source of truth stays in lib/stores/appearance.ts to
 * avoid module cycles; aliased here for discoverability)
 * ---------------------------------------------------------------------- */

export type {
  AppearancePreset,
  AppearancePresetConfig,
  BackgroundFit,
} from "@/lib/stores/appearance";
