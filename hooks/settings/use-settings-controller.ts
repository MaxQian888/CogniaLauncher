"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import { emitInvalidations } from "@/lib/cache/invalidation";
import { buildAppSettingsFromConfigSnapshot } from "@/lib/settings/reset-mapping";
import type { AppSettings, SettingsSection, TranslateFunction } from "@/types/settings";
import { useSettingsDefaults } from "./use-settings-defaults";
import { useSettingsDraft } from "./use-settings-draft";
import { useAppearanceControls } from "./use-appearance-controls";
import { useSettingsImportExport } from "./use-settings-import-export";
import { useSettingsConflict } from "./use-settings-conflict";

export interface UseSettingsControllerOptions {
  config: Record<string, string>;
  fetchConfig: () => Promise<Record<string, string>>;
  updateConfigValue: (key: string, value: string) => Promise<void>;
  resetConfig: () => Promise<void>;
  appSettings: AppSettings;
  setAppSettings: (settings: Partial<AppSettings>) => void;
  isDesktopRuntime: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  t: TranslateFunction;
}

/**
 * Façade composing the settings page domains — draft (two-snapshot model,
 * save/retry, section reset), appearance controls, import/export and
 * conflict resolution — and wiring their cross-domain seams: section-reset
 * dispatch, the reset-all flow, and the external-conflict notification.
 */
export function useSettingsController({
  config,
  fetchConfig,
  updateConfigValue,
  resetConfig,
  appSettings,
  setAppSettings,
  isDesktopRuntime,
  fileInputRef,
  t,
}: UseSettingsControllerOptions) {
  // Effective defaults: static fallback overlaid by Rust Settings::default()
  // on desktop. Powers per-row reset-to-default and inline default display.
  const defaults = useSettingsDefaults();

  const draft = useSettingsDraft({
    config,
    appSettings,
    setAppSettings,
    updateConfigValue,
    defaults,
    t,
  });

  const appearance = useAppearanceControls({
    updateConfigValue,
    fetchConfig,
    applyConfigPatch: draft.applyConfigPatch,
    clearValidationForKeys: draft.clearValidationForKeys,
    isDesktopRuntime,
    t,
  });

  const conflict = useSettingsConflict({
    conflictKeys: draft.draftConflictKeys,
    draftConfig: draft.localConfig,
    baselineConfig: draft.originalConfig,
    applyDraftValue: draft.handleChange,
    dismissConflictKey: draft.dismissConflictKey,
  });

  const [conflictDialogOpen, setConflictDialogOpen] = useState(false);
  const openConflictDialog = useCallback(() => setConflictDialogOpen(true), []);
  const closeConflictDialog = useCallback(() => setConflictDialogOpen(false), []);

  // Close the dialog as part of resolving the final conflict (event-driven —
  // the dialog's `open` prop also ANDs with hasConflicts as a render guard).
  const resolveConflict = useCallback(
    (key: string, resolution: Parameters<typeof conflict.resolveOne>[1]) => {
      if (conflict.conflicts.length <= 1) {
        setConflictDialogOpen(false);
      }
      conflict.resolveOne(key, resolution);
    },
    [conflict],
  );
  const resolveAllConflicts = useCallback(
    (resolution: Parameters<typeof conflict.resolveAll>[0]) => {
      setConflictDialogOpen(false);
      conflict.resolveAll(resolution);
    },
    [conflict],
  );

  // Surface newly appearing external conflicts (0 → N) with an actionable
  // toast instead of an auto-opened modal: a modal would interrupt typing and
  // block the failed-save retry flow. Keys that merely failed to save are
  // handled by the retry affordance, not the conflict dialog.
  const previousConflictCountRef = useRef(0);
  useEffect(() => {
    if (
      draft.externalConflictCount > 0 &&
      previousConflictCountRef.current === 0 &&
      !draft.saving
    ) {
      toast.warning(
        t("settings.conflictDetected", { count: draft.externalConflictCount }),
        {
          action: {
            label: t("settings.conflictResolveAction"),
            onClick: () => setConflictDialogOpen(true),
          },
        },
      );
    }
    previousConflictCountRef.current = draft.externalConflictCount;
  }, [draft.externalConflictCount, draft.saving, t]);

  // Section reset dispatch: the appearance section is store-driven and fully
  // owned by the appearance domain; everything else resets against the
  // draft baseline.
  const handleResetSection = useCallback(
    (sectionId: SettingsSection) => {
      if (sectionId === "appearance") {
        appearance.resetAppearanceSection();
        return;
      }
      draft.resetSection(sectionId);
    },
    [appearance, draft],
  );

  // Reset-all flow: backend reset → fresh snapshot → appearance restore →
  // draft adoption → cache invalidation.
  const handleReset = useCallback(async () => {
    try {
      await resetConfig();
      const resetSnapshot = await fetchConfig();

      await appearance.restoreAppearanceFromSnapshot(resetSnapshot);

      draft.adoptBackendSnapshot(resetSnapshot);
      setAppSettings(
        buildAppSettingsFromConfigSnapshot({
          configSnapshot: resetSnapshot,
          currentAppSettings: appSettings,
        }),
      );
      emitInvalidations(
        ["provider_data", "package_data", "environment_data"],
        "settings:reset",
      );
      toast.success(t("settings.settingsReset"));
    } catch (err) {
      toast.error(`${t("settings.resetFailed")}: ${err}`);
    }
  }, [
    resetConfig,
    fetchConfig,
    appearance,
    draft,
    setAppSettings,
    appSettings,
    t,
  ]);

  const importExport = useSettingsImportExport({
    getDraftConfig: draft.getDraftConfig,
    appSettings,
    setAppSettings,
    presets: appearance.presets,
    activePresetId: appearance.activePresetId,
    fetchConfig,
    applyImportedPresetCollection: appearance.applyImportedPresetCollection,
    adoptBackendSnapshot: draft.adoptBackendSnapshot,
    mergeImportedSettings: draft.mergeImportedSettings,
    fileInputRef,
    t,
  });

  return {
    defaults,
    draft,
    appearance,
    conflict: {
      ...conflict,
      resolveOne: resolveConflict,
      resolveAll: resolveAllConflicts,
    },
    importExport,
    conflictDialogOpen,
    openConflictDialog,
    closeConflictDialog,
    handleResetSection,
    handleReset,
  };
}
