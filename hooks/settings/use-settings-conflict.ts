"use client";

import { useCallback, useMemo } from "react";
import { SETTINGS_REGISTRY } from "@/lib/constants/settings-registry";
import { getSectionForConfigKey } from "@/lib/settings/section-utils";
import type { ConfigConflictEntry, ConflictResolution } from "@/types/settings";

export interface UseSettingsConflictOptions {
  /** Keys whose draft value diverged from a baseline that changed on disk. */
  conflictKeys: string[];
  draftConfig: Record<string, string>;
  baselineConfig: Record<string, string>;
  /** Writes a value into the draft (take-theirs path). */
  applyDraftValue: (key: string, value: string) => void;
  /** Removes a key from the page's conflict list once resolved. */
  dismissConflictKey: (key: string) => void;
}

export interface UseSettingsConflictReturn {
  conflicts: ConfigConflictEntry[];
  hasConflicts: boolean;
  resolveOne: (key: string, resolution: ConflictResolution) => void;
  resolveAll: (resolution: ConflictResolution) => void;
}

/**
 * Derives the conflict-resolution model for drafts that collided with a
 * baseline change (config edited elsewhere while the settings page held
 * unsaved changes). Pure derivation — the page keeps owning the state.
 *
 * keep-mine: the draft value stays and will overwrite on Save.
 * take-theirs: the new on-disk value replaces the draft value.
 */
export function useSettingsConflict({
  conflictKeys,
  draftConfig,
  baselineConfig,
  applyDraftValue,
  dismissConflictKey,
}: UseSettingsConflictOptions): UseSettingsConflictReturn {
  const conflicts = useMemo<ConfigConflictEntry[]>(
    () =>
      conflictKeys.map((key) => ({
        key,
        section: getSectionForConfigKey(key),
        labelKey: SETTINGS_REGISTRY.find((s) => s.key === key)?.labelKey,
        draftValue: draftConfig[key] ?? "",
        baselineValue: baselineConfig[key] ?? "",
      })),
    [conflictKeys, draftConfig, baselineConfig],
  );

  const resolveOne = useCallback(
    (key: string, resolution: ConflictResolution) => {
      if (resolution === "take-theirs") {
        applyDraftValue(key, baselineConfig[key] ?? "");
      }
      dismissConflictKey(key);
    },
    [applyDraftValue, dismissConflictKey, baselineConfig],
  );

  const resolveAll = useCallback(
    (resolution: ConflictResolution) => {
      for (const key of conflictKeys) {
        resolveOne(key, resolution);
      }
    },
    [conflictKeys, resolveOne],
  );

  return {
    conflicts,
    hasConflicts: conflicts.length > 0,
    resolveOne,
    resolveAll,
  };
}
