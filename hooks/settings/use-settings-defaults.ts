"use client";

import { useEffect, useMemo, useState } from "react";
import { configListDefaults, isTauri } from "@/lib/tauri";
import { SETTINGS_DEFAULTS } from "@/lib/constants/settings-defaults";
import type { SettingsDefaults } from "@/types/settings";

// Canonical definition lives in types/settings.ts.
export type { SettingsDefaults } from "@/types/settings";

interface DefaultsDrift {
  key: string;
  staticValue: string;
  backendValue: string;
}

function findDrift(backend: Record<string, string>): DefaultsDrift[] {
  const drifted: DefaultsDrift[] = [];
  for (const [key, staticValue] of Object.entries(SETTINGS_DEFAULTS)) {
    const backendValue = backend[key];
    if (backendValue !== undefined && backendValue !== staticValue) {
      drifted.push({ key, staticValue, backendValue });
    }
  }
  return drifted;
}

/**
 * Effective setting defaults: the static SETTINGS_DEFAULTS map is available
 * synchronously (first render, web mode, tests); on desktop the backend's
 * `config_list_defaults` overlays it once so Rust `Settings::default()` stays
 * the runtime source of truth. Drift between the two is surfaced as a dev
 * console warning instead of silently diverging.
 */
export function useSettingsDefaults(): SettingsDefaults {
  const [backendDefaults, setBackendDefaults] = useState<Record<string, string> | null>(
    null,
  );

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;

    configListDefaults()
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const [key, value] of entries) {
          map[key] = value;
        }
        if (process.env.NODE_ENV !== "production") {
          const drifted = findDrift(map);
          if (drifted.length > 0) {
            console.warn(
              "[settings] settings defaults drift between SETTINGS_DEFAULTS and Rust Settings::default():",
              drifted,
            );
          }
        }
        setBackendDefaults(map);
      })
      .catch(() => {
        // IPC unavailable — keep the static fallback.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return useMemo<SettingsDefaults>(() => {
    const all = backendDefaults
      ? { ...SETTINGS_DEFAULTS, ...backendDefaults }
      : SETTINGS_DEFAULTS;
    return {
      all,
      get: (key: string) => all[key],
      source: backendDefaults ? "backend" : "static",
    };
  }, [backendDefaults]);
}
