"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { useLocale } from "@/components/providers/locale-provider";
import {
  useAppearanceStore,
  DEFAULT_APPEARANCE_PRESET_ID,
} from "@/lib/stores/appearance";
import {
  APPEARANCE_DEFAULTS,
  areAppearancePresetConfigsEqual,
  buildWindowEffectRuntimeState,
  isThemeMode,
  normalizeAccentColor,
  normalizeChartColorTheme,
  normalizeInterfaceDensity,
  normalizeInterfaceRadius,
  normalizeLocale,
  normalizeReducedMotion,
  normalizeSupportedWindowEffects,
  normalizeThemeMode,
  normalizeWindowEffect,
  parseAppearanceConfig,
  type AppearanceConfigPath,
} from "@/lib/theme";
import {
  syncAppearanceConfigValue,
  syncAppearancePresetConfig,
} from "@/lib/theme/appearance-sync";
import { isTauri } from "@/lib/tauri";
import type { WindowEffectRuntimeState } from "@/lib/theme";
import type { AccentColor, InterfaceRadius } from "@/lib/theme/types";
import type {
  AppearancePreset,
  AppearancePresetConfig,
  TranslateFunction,
} from "@/types/settings";

export interface UseAppearanceControlsOptions {
  updateConfigValue: (key: string, value: string) => Promise<void>;
  fetchConfig: () => Promise<Record<string, string>>;
  /** Merge an appearance config patch into the page draft. */
  applyConfigPatch: (patch: Record<string, string>) => void;
  /** Clear validation errors for the given config keys. */
  clearValidationForKeys: (keys: string[]) => void;
  isDesktopRuntime: boolean;
  t: TranslateFunction;
}

export interface UseAppearanceControlsReturn {
  // Current values for rendering
  theme: string | undefined;
  locale: string;
  accentColor: ReturnType<typeof useAppearanceStore.getState>["accentColor"];
  chartColorTheme: ReturnType<typeof useAppearanceStore.getState>["chartColorTheme"];
  interfaceRadius: ReturnType<typeof useAppearanceStore.getState>["interfaceRadius"];
  interfaceDensity: ReturnType<typeof useAppearanceStore.getState>["interfaceDensity"];
  reducedMotion: boolean;
  windowEffect: ReturnType<typeof useAppearanceStore.getState>["windowEffect"];
  windowEffectRuntime: WindowEffectRuntimeState;
  presets: AppearancePreset[];
  activePresetId: string;
  hasAppearancePresetDivergence: boolean;
  // Change handlers (write-through + canonical readback)
  handleThemeChange: (newTheme: string) => Promise<void>;
  handleLocaleChange: (newLocale: "en" | "zh") => Promise<void>;
  handleAccentColorChange: (color: AccentColor) => Promise<void>;
  handleChartColorThemeChange: (theme: string) => Promise<void>;
  handleInterfaceRadiusChange: (radius: InterfaceRadius) => Promise<void>;
  handleInterfaceDensityChange: (density: string) => Promise<void>;
  handleReducedMotionChange: (reduced: boolean) => Promise<void>;
  handleWindowEffectChange: (effect: string) => Promise<void>;
  // Preset management
  setActivePresetId: (id: string) => void;
  handleApplyAppearancePreset: (presetId: string) => Promise<void>;
  handleSaveAppearancePreset: (name: string) => void;
  handleRenameAppearancePreset: (presetId: string, name: string) => void;
  handleDeleteAppearancePreset: (presetId: string) => void;
  // Import/export + reset integration
  buildFallbackPresetConfig: (
    settingsSnapshot: Record<string, string>,
  ) => AppearancePresetConfig;
  applyImportedPresetCollection: (
    presetsValue: unknown,
    activePresetValue: unknown,
    fallbackSnapshot: Record<string, string>,
  ) => void;
  /** Full appearance-section reset (store + presets + draft patch + backend). */
  resetAppearanceSection: () => void;
  /** Restores appearance state from a fresh backend snapshot (reset-all flow). */
  restoreAppearanceFromSnapshot: (
    snapshot: Record<string, string>,
  ) => Promise<void>;
}

/**
 * All appearance-domain behavior of the settings page: write-through change
 * handlers with canonical backend readback, preset workbench operations,
 * window-effect runtime probing, and the appearance flavors of section reset,
 * reset-all and import.
 */
export function useAppearanceControls({
  updateConfigValue,
  fetchConfig,
  applyConfigPatch,
  clearValidationForKeys,
  isDesktopRuntime,
  t,
}: UseAppearanceControlsOptions): UseAppearanceControlsReturn {
  const { locale, setLocale } = useLocale();
  const { theme, setTheme } = useTheme();
  const {
    accentColor,
    setAccentColor,
    chartColorTheme,
    setChartColorTheme,
    interfaceRadius,
    setInterfaceRadius,
    interfaceDensity,
    setInterfaceDensity,
    reducedMotion,
    setReducedMotion,
    backgroundEnabled,
    backgroundOpacity,
    backgroundBlur,
    backgroundFit,
    backgroundScale,
    backgroundPositionX,
    backgroundPositionY,
    windowEffect,
    setWindowEffect,
    presets,
    activePresetId,
    createPreset,
    renamePreset,
    deletePreset,
    setActivePresetId,
    applyPreset,
    replacePresetCollection,
    reset: resetAppearance,
  } = useAppearanceStore();
  const [supportedWindowEffects, setSupportedWindowEffects] = useState<string[]>([]);

  // Appearance settings handlers with shared write + readback reconciliation
  const syncAppearanceSetting = useCallback(
    async (key: AppearanceConfigPath, value: string): Promise<string> => {
      if (!isTauri()) return value;
      try {
        return await syncAppearanceConfigValue({
          key,
          value,
          updateConfigValue,
          fetchConfig,
        });
      } catch (err) {
        console.error(`Failed to sync ${key} to backend:`, err);
        return value;
      }
    },
    [updateConfigValue, fetchConfig],
  );

  const resetAppearanceControl = useCallback(
    async (key: keyof typeof APPEARANCE_DEFAULTS) => {
      switch (key) {
        case "theme": {
          setTheme(APPEARANCE_DEFAULTS.theme);
          const canonical = await syncAppearanceSetting(
            "appearance.theme",
            APPEARANCE_DEFAULTS.theme,
          );
          setTheme(normalizeThemeMode(canonical));
          break;
        }
        case "accentColor": {
          setAccentColor(APPEARANCE_DEFAULTS.accentColor);
          const canonical = await syncAppearanceSetting(
            "appearance.accent_color",
            APPEARANCE_DEFAULTS.accentColor,
          );
          setAccentColor(normalizeAccentColor(canonical));
          break;
        }
        case "chartColorTheme": {
          setChartColorTheme(APPEARANCE_DEFAULTS.chartColorTheme);
          const canonical = await syncAppearanceSetting(
            "appearance.chart_color_theme",
            APPEARANCE_DEFAULTS.chartColorTheme,
          );
          setChartColorTheme(normalizeChartColorTheme(canonical));
          break;
        }
        case "interfaceRadius": {
          setInterfaceRadius(APPEARANCE_DEFAULTS.interfaceRadius);
          const canonical = await syncAppearanceSetting(
            "appearance.interface_radius",
            String(APPEARANCE_DEFAULTS.interfaceRadius),
          );
          setInterfaceRadius(normalizeInterfaceRadius(canonical));
          break;
        }
        case "interfaceDensity": {
          setInterfaceDensity(APPEARANCE_DEFAULTS.interfaceDensity);
          const canonical = await syncAppearanceSetting(
            "appearance.interface_density",
            APPEARANCE_DEFAULTS.interfaceDensity,
          );
          setInterfaceDensity(normalizeInterfaceDensity(canonical));
          break;
        }
        case "reducedMotion": {
          setReducedMotion(APPEARANCE_DEFAULTS.reducedMotion);
          const canonical = await syncAppearanceSetting(
            "appearance.reduced_motion",
            String(APPEARANCE_DEFAULTS.reducedMotion),
          );
          setReducedMotion(normalizeReducedMotion(canonical));
          break;
        }
        case "windowEffect": {
          setWindowEffect(APPEARANCE_DEFAULTS.windowEffect);
          const canonical = await syncAppearanceSetting(
            "appearance.window_effect",
            APPEARANCE_DEFAULTS.windowEffect,
          );
          const canonicalEffect = normalizeWindowEffect(canonical);
          setWindowEffect(canonicalEffect);
          if (isTauri()) {
            const { windowEffectApply } = await import("@/lib/tauri");
            await windowEffectApply(canonicalEffect);
          }
          break;
        }
        case "locale": {
          setLocale(APPEARANCE_DEFAULTS.locale);
          const canonical = await syncAppearanceSetting(
            "appearance.language",
            APPEARANCE_DEFAULTS.locale,
          );
          setLocale(normalizeLocale(canonical));
          break;
        }
      }
    },
    [
      setTheme,
      setAccentColor,
      setChartColorTheme,
      setInterfaceRadius,
      setInterfaceDensity,
      setReducedMotion,
      setWindowEffect,
      setLocale,
      syncAppearanceSetting,
    ],
  );

  const handleThemeChange = useCallback(
    async (newTheme: string) => {
      if (!isThemeMode(newTheme)) {
        toast.error(t("settings.invalidTheme"));
        return;
      }

      const normalized = normalizeThemeMode(newTheme);
      setTheme(normalized);
      const canonical = await syncAppearanceSetting(
        "appearance.theme",
        normalized,
      );
      setTheme(normalizeThemeMode(canonical));
    },
    [setTheme, syncAppearanceSetting, t],
  );

  const handleLocaleChange = useCallback(
    async (newLocale: "en" | "zh") => {
      const normalized = normalizeLocale(newLocale);
      setLocale(normalized);
      const canonical = await syncAppearanceSetting(
        "appearance.language",
        normalized,
      );
      setLocale(normalizeLocale(canonical));
    },
    [setLocale, syncAppearanceSetting],
  );

  const handleAccentColorChange = useCallback(
    async (color: AccentColor) => {
      const normalized = normalizeAccentColor(color);
      setAccentColor(normalized);
      const canonical = await syncAppearanceSetting(
        "appearance.accent_color",
        normalized,
      );
      setAccentColor(normalizeAccentColor(canonical));
    },
    [setAccentColor, syncAppearanceSetting],
  );

  const handleChartColorThemeChange = useCallback(
    async (theme: string) => {
      const normalized = normalizeChartColorTheme(theme);
      setChartColorTheme(normalized);
      const canonical = await syncAppearanceSetting(
        "appearance.chart_color_theme",
        normalized,
      );
      setChartColorTheme(normalizeChartColorTheme(canonical));
    },
    [setChartColorTheme, syncAppearanceSetting],
  );

  const handleInterfaceRadiusChange = useCallback(
    async (radius: InterfaceRadius) => {
      const normalized = normalizeInterfaceRadius(radius);
      setInterfaceRadius(normalized);
      const canonical = await syncAppearanceSetting(
        "appearance.interface_radius",
        String(normalized),
      );
      setInterfaceRadius(normalizeInterfaceRadius(canonical));
    },
    [setInterfaceRadius, syncAppearanceSetting],
  );

  const handleInterfaceDensityChange = useCallback(
    async (density: string) => {
      const normalized = normalizeInterfaceDensity(density);
      setInterfaceDensity(normalized);
      const canonical = await syncAppearanceSetting(
        "appearance.interface_density",
        normalized,
      );
      setInterfaceDensity(normalizeInterfaceDensity(canonical));
    },
    [setInterfaceDensity, syncAppearanceSetting],
  );

  const handleReducedMotionChange = useCallback(
    async (reduced: boolean) => {
      const normalized = normalizeReducedMotion(reduced);
      setReducedMotion(normalized);
      const canonical = await syncAppearanceSetting(
        "appearance.reduced_motion",
        String(normalized),
      );
      setReducedMotion(normalizeReducedMotion(canonical));
    },
    [setReducedMotion, syncAppearanceSetting],
  );

  const handleWindowEffectChange = useCallback(
    async (effect: string) => {
      const normalized = normalizeWindowEffect(effect);
      setWindowEffect(normalized);

      if (isTauri()) {
        try {
          const { windowEffectApply } = await import("@/lib/tauri");
          await windowEffectApply(normalized);
        } catch (err) {
          console.error("Failed to apply window effect:", err);
        }
      }

      const canonical = await syncAppearanceSetting(
        "appearance.window_effect",
        normalized,
      );
      const canonicalEffect = normalizeWindowEffect(canonical);
      setWindowEffect(canonicalEffect);

      if (isTauri() && canonicalEffect !== normalized) {
        try {
          const { windowEffectApply } = await import("@/lib/tauri");
          await windowEffectApply(canonicalEffect);
        } catch (err) {
          console.error("Failed to reconcile window effect:", err);
        }
      }
    },
    [setWindowEffect, syncAppearanceSetting],
  );

  const updateLocalConfigFromPreset = useCallback(
    (preset: AppearancePresetConfig) => {
      applyConfigPatch({
        "appearance.theme": preset.theme,
        "appearance.accent_color": preset.accentColor,
        "appearance.chart_color_theme": preset.chartColorTheme,
        "appearance.interface_radius": String(preset.interfaceRadius),
        "appearance.interface_density": preset.interfaceDensity,
        "appearance.reduced_motion": String(preset.reducedMotion),
        "appearance.window_effect": preset.windowEffect,
      });
    },
    [applyConfigPatch],
  );

  const buildPresetFromCurrentState = useCallback((): AppearancePresetConfig => {
    return {
      theme: normalizeThemeMode(theme),
      accentColor: normalizeAccentColor(accentColor),
      chartColorTheme: normalizeChartColorTheme(chartColorTheme),
      interfaceRadius: normalizeInterfaceRadius(interfaceRadius),
      interfaceDensity: normalizeInterfaceDensity(interfaceDensity),
      reducedMotion: normalizeReducedMotion(reducedMotion),
      backgroundEnabled,
      backgroundOpacity,
      backgroundBlur,
      backgroundFit,
      backgroundScale,
      backgroundPositionX,
      backgroundPositionY,
      windowEffect: normalizeWindowEffect(windowEffect),
    };
  }, [
    theme,
    accentColor,
    chartColorTheme,
    interfaceRadius,
    interfaceDensity,
    reducedMotion,
    backgroundEnabled,
    backgroundOpacity,
    backgroundBlur,
    backgroundFit,
    backgroundScale,
    backgroundPositionX,
    backgroundPositionY,
    windowEffect,
  ]);

  const hasAppearancePresetDivergence = useMemo(() => {
    if (!presets || presets.length === 0) return false;
    const activePreset =
      presets.find((preset) => preset.id === activePresetId) ?? presets[0];
    const current = buildPresetFromCurrentState();
    return !areAppearancePresetConfigsEqual(current, activePreset.config);
  }, [activePresetId, buildPresetFromCurrentState, presets]);

  useEffect(() => {
    let active = true;

    if (!isDesktopRuntime) {
      setSupportedWindowEffects([]);
      return () => {
        active = false;
      };
    }

    void import("@/lib/tauri")
      .then(({ windowEffectGetSupported }) => windowEffectGetSupported())
      .then((supported) => {
        if (!active) return;
        setSupportedWindowEffects(normalizeSupportedWindowEffects(supported));
      })
      .catch(() => {
        if (!active) return;
        setSupportedWindowEffects([]);
      });

    return () => {
      active = false;
    };
  }, [isDesktopRuntime]);

  const windowEffectRuntime = useMemo(
    () =>
      buildWindowEffectRuntimeState({
        requested: normalizeWindowEffect(windowEffect),
        supported: supportedWindowEffects,
        desktop: isDesktopRuntime,
      }),
    [isDesktopRuntime, supportedWindowEffects, windowEffect],
  );

  const handleApplyAppearancePreset = useCallback(
    async (presetId: string) => {
      const selected = presets.find((preset) => preset.id === presetId);
      const appliedPreset = applyPreset(presetId);
      if (!selected || !appliedPreset) return;

      let canonicalPreset = appliedPreset;
      setTheme(appliedPreset.theme);

      if (isTauri()) {
        canonicalPreset = await syncAppearancePresetConfig({
          preset: appliedPreset,
          updateConfigValue,
          fetchConfig,
        });
      }

      setTheme(normalizeThemeMode(canonicalPreset.theme));
      setAccentColor(normalizeAccentColor(canonicalPreset.accentColor));
      setChartColorTheme(normalizeChartColorTheme(canonicalPreset.chartColorTheme));
      setInterfaceRadius(normalizeInterfaceRadius(canonicalPreset.interfaceRadius));
      setInterfaceDensity(normalizeInterfaceDensity(canonicalPreset.interfaceDensity));
      setReducedMotion(normalizeReducedMotion(canonicalPreset.reducedMotion));
      setWindowEffect(normalizeWindowEffect(canonicalPreset.windowEffect));
      updateLocalConfigFromPreset(canonicalPreset);

      if (isTauri()) {
        try {
          const { windowEffectApply } = await import("@/lib/tauri");
          await windowEffectApply(canonicalPreset.windowEffect);
        } catch (err) {
          console.error("Failed to apply preset window effect:", err);
        }
      }

      toast.success(
        t("settings.customizationPresetApplied", { name: selected.name }),
      );
    },
    [
      presets,
      applyPreset,
      setTheme,
      updateConfigValue,
      fetchConfig,
      setAccentColor,
      setChartColorTheme,
      setInterfaceRadius,
      setInterfaceDensity,
      setReducedMotion,
      setWindowEffect,
      updateLocalConfigFromPreset,
      t,
    ],
  );

  const handleSaveAppearancePreset = useCallback(
    (name: string) => {
      const trimmedName = name.trim();
      if (!trimmedName) return;
      const id = createPreset(trimmedName, buildPresetFromCurrentState());
      setActivePresetId(id);
      toast.success(t("settings.customizationPresetSaved", { name: trimmedName }));
    },
    [createPreset, buildPresetFromCurrentState, setActivePresetId, t],
  );

  const handleRenameAppearancePreset = useCallback(
    (presetId: string, name: string) => {
      const trimmedName = name.trim();
      if (!trimmedName || presetId === DEFAULT_APPEARANCE_PRESET_ID) return;
      renamePreset(presetId, trimmedName);
      toast.success(t("settings.customizationPresetRenamed", { name: trimmedName }));
    },
    [renamePreset, t],
  );

  const handleDeleteAppearancePreset = useCallback(
    (presetId: string) => {
      const preset = presets.find((candidate) => candidate.id === presetId);
      if (!preset || presetId === DEFAULT_APPEARANCE_PRESET_ID) return;
      deletePreset(presetId);
      toast.success(t("settings.customizationPresetDeleted", { name: preset.name }));
    },
    [deletePreset, presets, t],
  );

  const buildFallbackPresetConfig = useCallback(
    (settingsSnapshot: Record<string, string>): AppearancePresetConfig => {
      const parsed = parseAppearanceConfig(settingsSnapshot);
      return {
        theme: parsed.theme,
        accentColor: parsed.accentColor,
        chartColorTheme: parsed.chartColorTheme,
        interfaceRadius: parsed.interfaceRadius,
        interfaceDensity: parsed.interfaceDensity,
        reducedMotion: parsed.reducedMotion,
        backgroundEnabled,
        backgroundOpacity,
        backgroundBlur,
        backgroundFit,
        backgroundScale,
        backgroundPositionX,
        backgroundPositionY,
        windowEffect: parsed.windowEffect,
      };
    },
    [
      backgroundEnabled,
      backgroundOpacity,
      backgroundBlur,
      backgroundFit,
      backgroundScale,
      backgroundPositionX,
      backgroundPositionY,
    ],
  );

  const applyImportedPresetCollection = useCallback(
    (
      presetsValue: unknown,
      activePresetValue: unknown,
      fallbackSnapshot: Record<string, string>,
    ) => {
      if (Array.isArray(presetsValue) && presetsValue.length > 0) {
        replacePresetCollection(
          presetsValue as AppearancePreset[],
          typeof activePresetValue === "string" ? activePresetValue : undefined,
        );
        return;
      }

      const fallbackPreset = buildFallbackPresetConfig(fallbackSnapshot);
      replacePresetCollection(
        [
          {
            id: DEFAULT_APPEARANCE_PRESET_ID,
            name: "Default",
            config: fallbackPreset,
          },
        ],
        DEFAULT_APPEARANCE_PRESET_ID,
      );
    },
    [buildFallbackPresetConfig, replacePresetCollection],
  );

  // Full appearance-section reset: store + presets + draft patch + backend.
  const resetAppearanceSection = useCallback(() => {
    const appearanceDefaults: Record<AppearanceConfigPath, string> = {
      "appearance.theme": APPEARANCE_DEFAULTS.theme,
      "appearance.accent_color": APPEARANCE_DEFAULTS.accentColor,
      "appearance.chart_color_theme": APPEARANCE_DEFAULTS.chartColorTheme,
      "appearance.interface_radius": String(APPEARANCE_DEFAULTS.interfaceRadius),
      "appearance.interface_density": APPEARANCE_DEFAULTS.interfaceDensity,
      "appearance.reduced_motion": String(APPEARANCE_DEFAULTS.reducedMotion),
      "appearance.language": APPEARANCE_DEFAULTS.locale,
      "appearance.window_effect": APPEARANCE_DEFAULTS.windowEffect,
    };
    const customPresets = presets.filter(
      (preset) => preset.id !== DEFAULT_APPEARANCE_PRESET_ID,
    );

    resetAppearance();
    replacePresetCollection(
      [
        {
          id: DEFAULT_APPEARANCE_PRESET_ID,
          name: "Default",
          config: {
            theme: APPEARANCE_DEFAULTS.theme,
            accentColor: APPEARANCE_DEFAULTS.accentColor,
            chartColorTheme: APPEARANCE_DEFAULTS.chartColorTheme,
            interfaceRadius: APPEARANCE_DEFAULTS.interfaceRadius,
            interfaceDensity: APPEARANCE_DEFAULTS.interfaceDensity,
            reducedMotion: APPEARANCE_DEFAULTS.reducedMotion,
            backgroundEnabled: false,
            backgroundOpacity: 20,
            backgroundBlur: 0,
            backgroundFit: "cover",
            backgroundScale: 100,
            backgroundPositionX: 50,
            backgroundPositionY: 50,
            windowEffect: APPEARANCE_DEFAULTS.windowEffect,
          },
        },
        ...customPresets,
      ],
      DEFAULT_APPEARANCE_PRESET_ID,
    );

    applyConfigPatch(appearanceDefaults);
    clearValidationForKeys(Object.keys(appearanceDefaults));

    void (async () => {
      try {
        await Promise.all([
          resetAppearanceControl("theme"),
          resetAppearanceControl("accentColor"),
          resetAppearanceControl("chartColorTheme"),
          resetAppearanceControl("interfaceRadius"),
          resetAppearanceControl("interfaceDensity"),
          resetAppearanceControl("reducedMotion"),
          resetAppearanceControl("locale"),
          resetAppearanceControl("windowEffect"),
        ]);
      } catch (err) {
        console.error("Failed to reset appearance section:", err);
      }
    })();

    toast.success(
      t("settings.sectionReset", {
        section: t("settings.sections.appearance"),
      }),
    );
  }, [
    presets,
    resetAppearance,
    replacePresetCollection,
    applyConfigPatch,
    clearValidationForKeys,
    resetAppearanceControl,
    t,
  ]);

  // Restores appearance state from a fresh backend snapshot (reset-all flow).
  const restoreAppearanceFromSnapshot = useCallback(
    async (snapshot: Record<string, string>) => {
      const parsedAppearance = parseAppearanceConfig(snapshot);

      resetAppearance();
      setTheme(parsedAppearance.theme);
      setLocale(parsedAppearance.locale);
      setAccentColor(parsedAppearance.accentColor);
      setChartColorTheme(parsedAppearance.chartColorTheme);
      setInterfaceRadius(parsedAppearance.interfaceRadius);
      setInterfaceDensity(parsedAppearance.interfaceDensity);
      setReducedMotion(parsedAppearance.reducedMotion);
      setWindowEffect(parsedAppearance.windowEffect);
      replacePresetCollection(
        [
          {
            id: DEFAULT_APPEARANCE_PRESET_ID,
            name: "Default",
            config: {
              theme: parsedAppearance.theme,
              accentColor: parsedAppearance.accentColor,
              chartColorTheme: parsedAppearance.chartColorTheme,
              interfaceRadius: parsedAppearance.interfaceRadius,
              interfaceDensity: parsedAppearance.interfaceDensity,
              reducedMotion: parsedAppearance.reducedMotion,
              backgroundEnabled: false,
              backgroundOpacity: 20,
              backgroundBlur: 0,
              backgroundFit: "cover",
              backgroundScale: 100,
              backgroundPositionX: 50,
              backgroundPositionY: 50,
              windowEffect: parsedAppearance.windowEffect,
            },
          },
        ],
        DEFAULT_APPEARANCE_PRESET_ID,
      );

      if (isTauri()) {
        try {
          const { windowEffectApply } = await import("@/lib/tauri");
          await windowEffectApply(parsedAppearance.windowEffect);
        } catch (err) {
          console.error("Failed to apply reset window effect:", err);
        }
      }
    },
    [
      resetAppearance,
      setTheme,
      setLocale,
      setAccentColor,
      setChartColorTheme,
      setInterfaceRadius,
      setInterfaceDensity,
      setReducedMotion,
      setWindowEffect,
      replacePresetCollection,
    ],
  );

  return {
    theme,
    locale,
    accentColor,
    chartColorTheme,
    interfaceRadius,
    interfaceDensity,
    reducedMotion,
    windowEffect,
    windowEffectRuntime,
    presets,
    activePresetId,
    hasAppearancePresetDivergence,
    handleThemeChange,
    handleLocaleChange,
    handleAccentColorChange,
    handleChartColorThemeChange,
    handleInterfaceRadiusChange,
    handleInterfaceDensityChange,
    handleReducedMotionChange,
    handleWindowEffectChange,
    setActivePresetId,
    handleApplyAppearancePreset,
    handleSaveAppearancePreset,
    handleRenameAppearancePreset,
    handleDeleteAppearancePreset,
    buildFallbackPresetConfig,
    applyImportedPresetCollection,
    resetAppearanceSection,
    restoreAppearanceFromSnapshot,
  };
}
