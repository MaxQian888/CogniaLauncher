"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { validateField } from "@/lib/constants/settings-validation";
import {
  APP_SETTINGS_CONFIG_KEY_MAP,
  appSettingValueToConfigValue,
} from "@/lib/settings/app-settings-mapping";
import {
  applySectionReset,
  buildAppSettingsFromConfigSnapshot,
  clearSectionValidationErrors,
} from "@/lib/settings/reset-mapping";
import {
  getAffectedSections,
  SETTINGS_SECTION_CONFIG_PREFIXES,
} from "@/lib/settings/section-utils";
import { emitInvalidations } from "@/lib/cache/invalidation";
import type {
  AppSettings,
  AppSettingsDraftDiff,
  SettingsDefaults,
  SettingsSection,
  TranslateFunction,
} from "@/types/settings";

/** App settings whose config writes are managed by the tray runtime instead of Save. */
export const RUNTIME_TRAY_MANAGED_APP_SETTING_KEYS = new Set<keyof AppSettings>([
  "minimizeToTray",
  "startMinimized",
  "trayClickBehavior",
]);

export function getConfigDiffEntries(
  draft: Record<string, string>,
  baseline: Record<string, string>,
): Array<[string, string]> {
  const keys = new Set([...Object.keys(draft), ...Object.keys(baseline)]);
  const diffs: Array<[string, string]> = [];

  for (const key of keys) {
    const draftValue = draft[key] ?? "";
    const baselineValue = baseline[key] ?? "";
    if (draftValue !== baselineValue) {
      diffs.push([key, draftValue]);
    }
  }

  return diffs;
}

function hasConfigDiff(
  draft: Record<string, string>,
  baseline: Record<string, string>,
): boolean {
  return getConfigDiffEntries(draft, baseline).length > 0;
}

export interface UseSettingsDraftOptions {
  /** Backend config snapshot (the baseline source). */
  config: Record<string, string>;
  appSettings: AppSettings;
  setAppSettings: (settings: Partial<AppSettings>) => void;
  updateConfigValue: (key: string, value: string) => Promise<void>;
  defaults: SettingsDefaults;
  t: TranslateFunction;
}

export interface UseSettingsDraftReturn {
  // State
  localConfig: Record<string, string>;
  originalConfig: Record<string, string>;
  validationErrors: Record<string, string | null>;
  saving: boolean;
  failedSaveKeys: string[];
  draftConflictKeys: string[];
  // Derived
  configDiffEntries: Array<[string, string]>;
  configDiffKeys: string[];
  appSettingsDiffEntries: AppSettingsDraftDiff[];
  hasChanges: boolean;
  modifiedSearchKeys: Set<string>;
  conflictSections: SettingsSection[];
  externalConflictCount: number;
  totalPendingChanges: number;
  sectionHasChanges: (sectionId: SettingsSection) => boolean;
  sectionHasConflict: (sectionId: SettingsSection) => boolean;
  sectionHasDraftState: (sectionId: SettingsSection) => boolean;
  hasValidationErrors: () => boolean;
  // Mutations
  handleChange: (key: string, value: string) => void;
  handleResetSettingToDefault: (key: string) => void;
  dismissConflictKey: (key: string) => void;
  applyConfigPatch: (patch: Record<string, string>) => void;
  clearValidationForKeys: (keys: string[]) => void;
  adoptBackendSnapshot: (snapshot: Record<string, string>) => void;
  mergeImportedSettings: (
    settings: Record<string, string>,
    errors: Record<string, string | null>,
  ) => void;
  getDraftConfig: () => Record<string, string>;
  /** Clears a key's failed-save state after an out-of-band successful write. */
  markKeySaved: (configKey: string) => void;
  /** Records a failed out-of-band write so the retry affordance covers it. */
  markKeySaveFailed: (configKey: string, message: string) => void;
  validateAllFields: () => boolean;
  handleSave: (retryFailedOnly?: boolean) => Promise<void>;
  handleRetryFailedSaves: () => void;
  handleDiscardChanges: () => void;
  /** Resets a config-backed section to its baseline (appearance is handled elsewhere). */
  resetSection: (sectionId: SettingsSection) => void;
}

/**
 * Core draft domain of the settings page: the two-snapshot model
 * (originalConfig baseline + localConfig draft), validation, dirty/diff
 * tracking, conflict detection against external baseline changes, the
 * batched Save flow with per-key failure retry, and section resets.
 */
export function useSettingsDraft({
  config,
  appSettings,
  setAppSettings,
  updateConfigValue,
  defaults,
  t,
}: UseSettingsDraftOptions): UseSettingsDraftReturn {
  const [localConfig, setLocalConfig] = useState<Record<string, string>>({});
  const [originalConfig, setOriginalConfig] = useState<Record<string, string>>(
    {},
  );
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string | null>
  >({});
  const [saving, setSaving] = useState(false);
  const [failedSaveKeys, setFailedSaveKeys] = useState<string[]>([]);
  const [, setFailedSaveMessages] = useState<Record<string, string>>({});
  const [draftConflictKeys, setDraftConflictKeys] = useState<string[]>([]);
  const localConfigRef = useRef<Record<string, string>>(localConfig);
  const originalConfigRef = useRef<Record<string, string>>(originalConfig);

  const configDiffEntries = useMemo(
    () => getConfigDiffEntries(localConfig, originalConfig),
    [localConfig, originalConfig],
  );
  const hasConfigDraftChanges = configDiffEntries.length > 0;
  const configDiffKeys = useMemo(
    () => configDiffEntries.map(([key]) => key),
    [configDiffEntries],
  );

  const appSettingsDiffEntries = useMemo<AppSettingsDraftDiff[]>(() => {
    const diffs: AppSettingsDraftDiff[] = [];

    for (const appKey of Object.keys(APP_SETTINGS_CONFIG_KEY_MAP) as Array<
      keyof typeof APP_SETTINGS_CONFIG_KEY_MAP
    >) {
      if (RUNTIME_TRAY_MANAGED_APP_SETTING_KEYS.has(appKey)) {
        continue;
      }
      const configKey = APP_SETTINGS_CONFIG_KEY_MAP[appKey];
      if (!(configKey in localConfig) && !(configKey in originalConfig)) {
        continue;
      }
      const configValue = appSettingValueToConfigValue(
        appKey,
        appSettings[appKey],
      );
      if (configValue === null) {
        continue;
      }
      if ((originalConfig[configKey] ?? "") === configValue) {
        continue;
      }

      diffs.push({
        appKey,
        configKey,
        value: configValue,
        section: configKey.startsWith("updates.") ? "updates" : "tray",
      });
    }

    return diffs;
  }, [appSettings, localConfig, originalConfig]);

  const hasChanges = hasConfigDraftChanges || appSettingsDiffEntries.length > 0;

  // Keys with pending draft changes (config draft + app-settings draft),
  // powering the @modified search filter token.
  const modifiedSearchKeys = useMemo(() => {
    const keys = new Set<string>(configDiffKeys);
    for (const entry of appSettingsDiffEntries) {
      keys.add(entry.configKey);
    }
    return keys;
  }, [configDiffKeys, appSettingsDiffEntries]);

  const conflictSections = useMemo(
    () => getAffectedSections(draftConflictKeys),
    [draftConflictKeys],
  );

  // Conflicts not attributable to this page's own failed saves — i.e. real
  // external baseline edits.
  const externalConflictCount = useMemo(
    () => draftConflictKeys.filter((key) => !failedSaveKeys.includes(key)).length,
    [draftConflictKeys, failedSaveKeys],
  );

  const sectionHasChanges = useCallback(
    (sectionId: SettingsSection): boolean => {
      const prefixes = SETTINGS_SECTION_CONFIG_PREFIXES[sectionId] || [];
      const hasConfigSectionDiff = configDiffKeys.some((key) =>
        prefixes.some((prefix) => key.startsWith(prefix)),
      );
      const hasAppSettingsSectionDiff = appSettingsDiffEntries.some(
        (entry) => entry.section === sectionId,
      );
      return hasConfigSectionDiff || hasAppSettingsSectionDiff;
    },
    [configDiffKeys, appSettingsDiffEntries],
  );

  const sectionHasConflict = useCallback(
    (sectionId: SettingsSection): boolean => conflictSections.includes(sectionId),
    [conflictSections],
  );

  const sectionHasDraftState = useCallback(
    (sectionId: SettingsSection): boolean =>
      sectionHasChanges(sectionId) || sectionHasConflict(sectionId),
    [sectionHasChanges, sectionHasConflict],
  );

  const totalPendingChanges =
    configDiffEntries.length + appSettingsDiffEntries.length;

  useEffect(() => {
    localConfigRef.current = localConfig;
  }, [localConfig]);

  useEffect(() => {
    originalConfigRef.current = originalConfig;
  }, [originalConfig]);

  // Baseline adoption + conflict detection: when the backend snapshot changes
  // it becomes the new baseline; open drafts that disagree with it are
  // flagged as conflicts instead of being silently overwritten.
  useEffect(() => {
    const hadDrafts = hasConfigDiff(
      localConfigRef.current,
      originalConfigRef.current,
    );
    const changedBaselineKeys = getConfigDiffEntries(
      config,
      originalConfigRef.current,
    ).map(([key]) => key);
    setOriginalConfig(config);
    if (!saving && !hadDrafts) {
      setLocalConfig(config);
      setDraftConflictKeys([]);
      setFailedSaveKeys([]);
      setFailedSaveMessages({});
      return;
    }

    if (!saving && hadDrafts) {
      const conflictKeys = changedBaselineKeys.filter((key) => {
        const draftValue = localConfigRef.current[key] ?? "";
        const nextBaselineValue = config[key] ?? "";
        return draftValue !== nextBaselineValue;
      });
      setDraftConflictKeys(conflictKeys);
    }
  }, [config, saving]);

  // Warn before closing the window with unsaved changes.
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasChanges) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasChanges]);

  const handleChange = useCallback(
    (key: string, value: string) => {
      setLocalConfig((prev) => ({ ...prev, [key]: value }));

      const validationError = validateField(key, value, t);
      setValidationErrors((prev) => ({ ...prev, [key]: validationError }));
    },
    [t],
  );

  // Per-setting reset: drafts the effective default (still requires Save),
  // flowing through handleChange so validation and dirty tracking apply.
  const handleResetSettingToDefault = useCallback(
    (key: string) => {
      handleChange(key, defaults.get(key) ?? "");
    },
    [handleChange, defaults],
  );

  const dismissConflictKey = useCallback((key: string) => {
    setDraftConflictKeys((prev) => prev.filter((existing) => existing !== key));
  }, []);

  const applyConfigPatch = useCallback((patch: Record<string, string>) => {
    setLocalConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const clearValidationForKeys = useCallback((keys: string[]) => {
    setValidationErrors((prev) => {
      const next = { ...prev };
      for (const key of keys) {
        next[key] = null;
      }
      return next;
    });
  }, []);

  const adoptBackendSnapshot = useCallback((snapshot: Record<string, string>) => {
    setLocalConfig(snapshot);
    setOriginalConfig(snapshot);
    setValidationErrors({});
    setDraftConflictKeys([]);
    setFailedSaveKeys([]);
    setFailedSaveMessages({});
  }, []);

  const mergeImportedSettings = useCallback(
    (
      settings: Record<string, string>,
      errors: Record<string, string | null>,
    ) => {
      setLocalConfig((prev) => ({ ...prev, ...settings }));
      setValidationErrors((prev) => ({ ...prev, ...errors }));
      setFailedSaveKeys([]);
      setFailedSaveMessages({});
    },
    [],
  );

  const getDraftConfig = useCallback(() => localConfigRef.current, []);

  const markKeySaved = useCallback((configKey: string) => {
    setFailedSaveKeys((prev) => prev.filter((candidate) => candidate !== configKey));
    setFailedSaveMessages((prev) => {
      if (!(configKey in prev)) return prev;
      const next = { ...prev };
      delete next[configKey];
      return next;
    });
  }, []);

  const markKeySaveFailed = useCallback((configKey: string, message: string) => {
    setFailedSaveKeys((prev) =>
      prev.includes(configKey) ? prev : [...prev, configKey],
    );
    setFailedSaveMessages((prev) => ({ ...prev, [configKey]: message }));
  }, []);

  const hasValidationErrors = useCallback(() => {
    return Object.values(validationErrors).some((error) => error !== null);
  }, [validationErrors]);

  const validateAllFields = useCallback(() => {
    const errors: Record<string, string | null> = {};
    let hasErrors = false;

    for (const [key, value] of Object.entries(localConfig)) {
      const error = validateField(key, value, t);
      errors[key] = error;
      if (error) hasErrors = true;
    }

    setValidationErrors(errors);
    return !hasErrors;
  }, [localConfig, t]);

  const handleSave = useCallback(
    async (retryFailedOnly = false) => {
      if (!validateAllFields()) {
        toast.error(t("settings.validationError"));
        return;
      }

      const pendingChanges = new Map<string, string>();
      for (const [key, value] of configDiffEntries) {
        if (retryFailedOnly && !failedSaveKeys.includes(key)) continue;
        pendingChanges.set(key, value);
      }
      for (const entry of appSettingsDiffEntries) {
        if (retryFailedOnly && !failedSaveKeys.includes(entry.configKey)) {
          continue;
        }
        pendingChanges.set(entry.configKey, entry.value);
      }

      const changedKeys = Array.from(pendingChanges.entries());
      if (changedKeys.length === 0) {
        toast.info(t("settings.noChanges"));
        return;
      }

      setSaving(true);
      const saveToastId = toast.loading(
        t("settings.savingProgress", { current: 0, total: changedKeys.length }),
      );

      const failed: Record<string, string> = {};
      const succeeded: Array<[string, string]> = [];

      for (let i = 0; i < changedKeys.length; i++) {
        const [key, value] = changedKeys[i];
        try {
          await updateConfigValue(key, value);
          succeeded.push([key, value]);
        } catch (err) {
          failed[key] = err instanceof Error ? err.message : String(err);
        } finally {
          toast.loading(
            t("settings.savingProgress", { current: i + 1, total: changedKeys.length }),
            { id: saveToastId },
          );
        }
      }

      if (succeeded.length > 0) {
        setOriginalConfig((prev) => {
          const next = { ...prev };
          for (const [key, value] of succeeded) {
            next[key] = value;
          }
          return next;
        });

        if (
          succeeded.some(
            ([key]) =>
              key.startsWith("providers.") ||
              key.startsWith("provider_settings."),
          )
        ) {
          emitInvalidations(
            ["provider_data", "package_data", "environment_data"],
            "settings:provider-config-save",
          );
        }
      }

      const nextFailedKeys = Object.keys(failed);
      setFailedSaveKeys(nextFailedKeys);
      setFailedSaveMessages(failed);
      setDraftConflictKeys((prev) =>
        prev.filter((key) => nextFailedKeys.includes(key)),
      );

      setSaving(false);
      toast.dismiss(saveToastId);

      if (nextFailedKeys.length === 0) {
        toast.success(t("settings.settingsSaved"));
      } else if (nextFailedKeys.length < changedKeys.length) {
        toast.warning(
          t("settings.partialSaveError", { count: nextFailedKeys.length }),
        );
      } else {
        toast.error(t("settings.saveFailed"));
      }
    },
    [
      validateAllFields,
      configDiffEntries,
      failedSaveKeys,
      appSettingsDiffEntries,
      updateConfigValue,
      t,
    ],
  );

  const handleRetryFailedSaves = useCallback(() => {
    void handleSave(true);
  }, [handleSave]);

  const handleDiscardChanges = useCallback(() => {
    setLocalConfig(originalConfig);
    setAppSettings(
      buildAppSettingsFromConfigSnapshot({
        configSnapshot: originalConfig,
        currentAppSettings: appSettings,
      }),
    );
    setValidationErrors({});
    setDraftConflictKeys([]);
    setFailedSaveKeys([]);
    setFailedSaveMessages({});
  }, [originalConfig, setAppSettings, appSettings]);

  // Resets a config-backed section's draft to the baseline. The appearance
  // section is store-driven and handled by useAppearanceControls instead.
  const resetSection = useCallback(
    (sectionId: SettingsSection) => {
      const sectionResetResult = applySectionReset({
        sectionId,
        draft: localConfig,
        baseline: originalConfig,
      });
      setLocalConfig(sectionResetResult.nextDraft);
      setValidationErrors((prev) =>
        clearSectionValidationErrors({
          errors: prev,
          resetKeys: sectionResetResult.resetKeys,
        }),
      );
      setAppSettings(
        buildAppSettingsFromConfigSnapshot({
          configSnapshot: sectionResetResult.nextDraft,
          currentAppSettings: appSettings,
        }),
      );
      setDraftConflictKeys((prev) =>
        prev.filter((key) => !sectionResetResult.resetKeys.includes(key)),
      );
      setFailedSaveKeys((prev) =>
        prev.filter((key) => !sectionResetResult.resetKeys.includes(key)),
      );
      setFailedSaveMessages((prev) => {
        const next = { ...prev };
        for (const key of sectionResetResult.resetKeys) {
          delete next[key];
        }
        return next;
      });

      toast.success(
        t("settings.sectionReset", {
          section: t(`settings.sections.${sectionId}`),
        }),
      );
    },
    [originalConfig, localConfig, appSettings, setAppSettings, t],
  );

  return {
    localConfig,
    originalConfig,
    validationErrors,
    saving,
    failedSaveKeys,
    draftConflictKeys,
    configDiffEntries,
    configDiffKeys,
    appSettingsDiffEntries,
    hasChanges,
    modifiedSearchKeys,
    conflictSections,
    externalConflictCount,
    totalPendingChanges,
    sectionHasChanges,
    sectionHasConflict,
    sectionHasDraftState,
    hasValidationErrors,
    handleChange,
    handleResetSettingToDefault,
    dismissConflictKey,
    applyConfigPatch,
    clearValidationForKeys,
    adoptBackendSnapshot,
    mergeImportedSettings,
    getDraftConfig,
    markKeySaved,
    markKeySaveFailed,
    validateAllFields,
    handleSave,
    handleRetryFailedSaves,
    handleDiscardChanges,
    resetSection,
  };
}
