/**
 * Appearance persistence reconciliation — single-source-of-truth rules:
 *
 * - Desktop: backend config.toml is the source of truth. Present keys win
 *   over the store; missing/empty keys are seeded FROM the store (first-boot
 *   convergence) instead of resetting the user's preferences to defaults.
 * - Web: the zustand-persisted store is the source of truth; present backend
 *   keys (if any) are still adopted but nothing is written back.
 * - Invalid backend values normalize to their defaults, are reported, and on
 *   desktop are written back canonically.
 *
 * Pure derivation — the effect hook (use-appearance-config-sync) applies the
 * returned updates/writes.
 */
import {
  APPEARANCE_CONFIG_PATHS,
  normalizeAppearanceConfigValue,
  parseAppearanceConfig,
  type AppearanceConfigKey,
  type AppearanceConfigPath,
  type ParsedAppearanceConfig,
} from "@/lib/theme/appearance";
import type {
  AccentColor,
  ChartColorTheme,
  InterfaceDensity,
  InterfaceRadius,
  ThemeMode,
  WindowEffect,
} from "@/lib/theme/types";
import type { Locale } from "@/lib/i18n";

/** Current appearance values as held by the store / theme / locale providers. */
export interface AppearanceStoreSnapshot {
  theme: ThemeMode;
  accentColor: AccentColor;
  chartColorTheme: ChartColorTheme;
  interfaceRadius: InterfaceRadius;
  interfaceDensity: InterfaceDensity;
  reducedMotion: boolean;
  windowEffect: WindowEffect;
  locale: Locale;
}

export interface AppearanceReconcileResult {
  /** Backend → store updates (only fields that actually differ). */
  storeUpdates: Partial<AppearanceStoreSnapshot>;
  /** Store → backend writes: seeds for missing keys + canonical fixes. */
  backendWrites: Array<[AppearanceConfigPath, string]>;
  /** Backend keys whose raw value was invalid (normalized to defaults). */
  invalidKeys: AppearanceConfigKey[];
}

/** Maps a config key to the snapshot field holding its store value. */
const KEY_TO_SNAPSHOT_FIELD: Record<
  AppearanceConfigKey,
  keyof AppearanceStoreSnapshot
> = {
  theme: "theme",
  accentColor: "accentColor",
  chartColorTheme: "chartColorTheme",
  interfaceRadius: "interfaceRadius",
  interfaceDensity: "interfaceDensity",
  reducedMotion: "reducedMotion",
  windowEffect: "windowEffect",
  language: "locale",
};

/** Maps a config key to the parsed-config field holding its backend value. */
const KEY_TO_PARSED_FIELD: Record<
  AppearanceConfigKey,
  keyof Omit<ParsedAppearanceConfig, "invalidKeys">
> = {
  theme: "theme",
  accentColor: "accentColor",
  chartColorTheme: "chartColorTheme",
  interfaceRadius: "interfaceRadius",
  interfaceDensity: "interfaceDensity",
  reducedMotion: "reducedMotion",
  windowEffect: "windowEffect",
  language: "locale",
};

const APPEARANCE_KEYS = Object.keys(
  APPEARANCE_CONFIG_PATHS,
) as AppearanceConfigKey[];

/** Stringify a store value the way the backend config expects it. */
export function appearanceStoreValueAsString(
  key: AppearanceConfigKey,
  store: AppearanceStoreSnapshot,
): string {
  return String(store[KEY_TO_SNAPSHOT_FIELD[key]]);
}

export function reconcileAppearance(
  config: Record<string, string>,
  store: AppearanceStoreSnapshot,
  isDesktop: boolean,
): AppearanceReconcileResult {
  const parsed = parseAppearanceConfig(config);
  const storeUpdates: Partial<AppearanceStoreSnapshot> = {};
  const backendWrites: Array<[AppearanceConfigPath, string]> = [];

  for (const key of APPEARANCE_KEYS) {
    const path = APPEARANCE_CONFIG_PATHS[key];
    const raw = config[path];
    const missing = raw === undefined || raw === "";

    if (missing) {
      // Store stays authoritative; on desktop seed the backend with it.
      if (isDesktop) {
        backendWrites.push([path, appearanceStoreValueAsString(key, store)]);
      }
      continue;
    }

    const parsedValue = parsed[KEY_TO_PARSED_FIELD[key]];
    const storeValue = store[KEY_TO_SNAPSHOT_FIELD[key]];
    if (parsedValue !== storeValue) {
      // Backend wins for present keys (desktop and web alike).
      (storeUpdates as Record<string, unknown>)[KEY_TO_SNAPSHOT_FIELD[key]] =
        parsedValue;
    }

    if (parsed.invalidKeys.includes(key) && isDesktop) {
      // Write the canonical (normalized) value back so the file heals.
      backendWrites.push([path, normalizeAppearanceConfigValue(path, raw)]);
    }
  }

  return { storeUpdates, backendWrites, invalidKeys: parsed.invalidKeys };
}
