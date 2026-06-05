"use client";

import { useCallback, useState, type RefObject } from "react";
import { toast } from "sonner";
import { isTauri } from "@/lib/tauri";
import { readClipboard, writeClipboard } from "@/lib/clipboard";
import { validateField } from "@/lib/constants/settings-validation";
import {
  buildImportDiffSummary,
  normalizeImportedAppSettings,
  validateImportPayload,
  type SettingsImportPayload,
} from "@/lib/settings/import-validation";
import type {
  AppSettings,
  AppearancePreset,
  ImportPreviewState,
  TranslateFunction,
} from "@/types/settings";

export interface UseSettingsImportExportOptions {
  /** Current draft config snapshot (ref-style getter to avoid stale closures). */
  getDraftConfig: () => Record<string, string>;
  appSettings: AppSettings;
  setAppSettings: (settings: Partial<AppSettings>) => void;
  presets: AppearancePreset[];
  activePresetId: string;
  fetchConfig: () => Promise<Record<string, string>>;
  /** Replaces preset collection from an imported payload (appearance-owned). */
  applyImportedPresetCollection: (
    presetsValue: unknown,
    activePresetValue: unknown,
    fallbackSnapshot: Record<string, string>,
  ) => void;
  /** Replaces draft + baseline with a fresh backend snapshot and clears draft state. */
  adoptBackendSnapshot: (snapshot: Record<string, string>) => void;
  /** Merges flat settings into the draft and applies the given validation errors. */
  mergeImportedSettings: (
    settings: Record<string, string>,
    errors: Record<string, string | null>,
  ) => void;
  /** Hidden file input used by the file-import flow. */
  fileInputRef: RefObject<HTMLInputElement | null>;
  t: TranslateFunction;
}

export interface UseSettingsImportExportReturn {
  importPreview: ImportPreviewState | null;
  buildExportData: () => Promise<Record<string, unknown>>;
  applyImportedSettings: (payload: SettingsImportPayload) => Promise<void>;
  queueImportPreview: (content: string) => void;
  handleConfirmImport: () => Promise<void>;
  handleCancelImportPreview: () => void;
  handleExport: () => Promise<void>;
  handleExportToClipboard: () => Promise<void>;
  handleImport: (event: React.ChangeEvent<HTMLInputElement>) => void;
  handleImportFromClipboard: () => Promise<void>;
}

/**
 * Settings import/export orchestration: v3 envelope export (flat settings +
 * desktop TOML), v1/v2/v3 import with validation, diff preview and degraded
 * web application. Draft mutations are delegated back to the owner through
 * adoptBackendSnapshot / mergeImportedSettings.
 */
export function useSettingsImportExport({
  getDraftConfig,
  appSettings,
  setAppSettings,
  presets,
  activePresetId,
  fetchConfig,
  applyImportedPresetCollection,
  adoptBackendSnapshot,
  mergeImportedSettings,
  fileInputRef,
  t,
}: UseSettingsImportExportOptions): UseSettingsImportExportReturn {
  const [importPreview, setImportPreview] = useState<ImportPreviewState | null>(
    null,
  );

  // v3 envelope: a flat `settings` map is always included so the export can
  // be imported in both runtimes; on desktop the full backend TOML rides
  // along for a lossless restore. v1/v2 payloads remain importable.
  const buildExportData = useCallback(async (): Promise<
    Record<string, unknown>
  > => {
    const envelope: Record<string, unknown> = {
      version: "3.0",
      exportedAt: new Date().toISOString(),
      settings: getDraftConfig(),
      appSettings,
      appearancePresets: presets,
      appearanceActivePresetId: activePresetId,
    };
    if (isTauri()) {
      const { configExport } = await import("@/lib/tauri");
      envelope.backendConfig = await configExport();
    }
    return envelope;
  }, [getDraftConfig, appSettings, presets, activePresetId]);

  const applyImportedSettings = useCallback(
    async (payload: SettingsImportPayload) => {
      // Lossless TOML restore: v2 always carries it; v3 carries it on
      // desktop exports and applies it only when this runtime is desktop.
      const backendConfigToApply =
        "version" in payload && payload.version === "2.0"
          ? payload.backendConfig
          : "version" in payload &&
              payload.version === "3.0" &&
              payload.backendConfig &&
              isTauri()
            ? payload.backendConfig
            : undefined;

      if (backendConfigToApply !== undefined) {
        const { configImport } = await import("@/lib/tauri");
        await configImport(backendConfigToApply);
        const importedAppSettings = normalizeImportedAppSettings(
          payload.appSettings,
        );
        if (importedAppSettings && Object.keys(importedAppSettings).length > 0) {
          setAppSettings(importedAppSettings);
        }
        const refreshedConfig = await fetchConfig();
        applyImportedPresetCollection(
          payload.appearancePresets,
          payload.appearanceActivePresetId,
          refreshedConfig,
        );
        adoptBackendSnapshot(refreshedConfig);
        toast.success(t("settings.importSuccess"));
        return;
      }

      if (!("settings" in payload)) {
        // v2 payload without an applicable backend config cannot reach here
        // (validation rejects v2 on web), but guard for type safety.
        toast.error(t("settings.importInvalidFormat"));
        return;
      }

      const mergedSettings = {
        ...getDraftConfig(),
        ...payload.settings,
      };
      applyImportedPresetCollection(
        payload.appearancePresets,
        payload.appearanceActivePresetId,
        mergedSettings,
      );

      const errors: Record<string, string | null> = {};
      for (const [key, value] of Object.entries(payload.settings)) {
        errors[key] = validateField(key, value, t);
      }
      mergeImportedSettings(payload.settings, errors);

      const importedAppSettings = normalizeImportedAppSettings(payload.appSettings);
      if (importedAppSettings && Object.keys(importedAppSettings).length > 0) {
        setAppSettings(importedAppSettings);
      }

      toast.success(t("settings.importSuccess"));

      // Degraded v3 import (web runtime with a desktop TOML in the payload):
      // flat settings applied, lossless backend restore skipped.
      if (
        "version" in payload &&
        payload.version === "3.0" &&
        payload.backendConfig &&
        !isTauri()
      ) {
        toast.warning(t("settings.importSkippedBackend"));
      }
    },
    [
      getDraftConfig,
      setAppSettings,
      fetchConfig,
      applyImportedPresetCollection,
      adoptBackendSnapshot,
      mergeImportedSettings,
      t,
    ],
  );

  const queueImportPreview = useCallback(
    (content: string) => {
      const validationResult = validateImportPayload(content, {
        isTauri: isTauri(),
      });
      if (!validationResult.valid || !validationResult.payload) {
        const issueMessage = validationResult.issues[0]?.message;
        toast.error(issueMessage ?? t("settings.importInvalidFormat"));
        return;
      }

      const diff = buildImportDiffSummary(
        validationResult.payload,
        getDraftConfig(),
        { isTauri: isTauri() },
      );
      setImportPreview({
        payload: validationResult.payload,
        diff,
      });
    },
    [getDraftConfig, t],
  );

  const handleConfirmImport = useCallback(async () => {
    if (!importPreview) return;
    try {
      await applyImportedSettings(importPreview.payload);
      setImportPreview(null);
    } catch {
      toast.error(t("settings.importFailed"));
    }
  }, [applyImportedSettings, importPreview, t]);

  const handleCancelImportPreview = useCallback(() => {
    setImportPreview(null);
  }, []);

  const handleExport = useCallback(async () => {
    try {
      const exportData = await buildExportData();
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cognia-settings-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t("settings.exportSuccess"));
    } catch {
      toast.error(t("settings.saveFailed"));
    }
  }, [buildExportData, t]);

  const handleExportToClipboard = useCallback(async () => {
    try {
      const exportData = await buildExportData();
      await writeClipboard(JSON.stringify(exportData, null, 2));
      toast.success(t("settings.exportToClipboard"));
    } catch {
      toast.error(t("settings.saveFailed"));
    }
  }, [buildExportData, t]);

  const handleImport = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const content = e.target?.result as string;
          queueImportPreview(content);
        } catch {
          toast.error(t("settings.importFailed"));
        }
      };
      reader.readAsText(file);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [queueImportPreview, fileInputRef, t],
  );

  const handleImportFromClipboard = useCallback(async () => {
    try {
      const text = await readClipboard();
      if (!text?.trim()) {
        toast.error(t("settings.clipboardEmpty"));
        return;
      }
      queueImportPreview(text);
    } catch {
      toast.error(t("settings.importFailed"));
    }
  }, [queueImportPreview, t]);

  return {
    importPreview,
    buildExportData,
    applyImportedSettings,
    queueImportPreview,
    handleConfirmImport,
    handleCancelImportPreview,
    handleExport,
    handleExportToClipboard,
    handleImport,
    handleImportFromClipboard,
  };
}
