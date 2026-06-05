"use client";

import { RegistrySection } from "./registry-section";
import type { SettingsDefaults } from "@/types/settings";

interface GeneralSettingsProps {
  localConfig: Record<string, string>;
  errors: Record<string, string | null>;
  onValueChange: (key: string, value: string) => void;
  t: (key: string) => string;
  originalConfig?: Record<string, string>;
  defaults?: SettingsDefaults;
  onResetToDefault?: (key: string) => void;
  onNavigateRelated?: (key: string) => void;
}

/** Registry-driven general section: rows are generated from SETTINGS_REGISTRY. */
export function GeneralSettings({
  localConfig,
  errors,
  onValueChange,
  t,
  originalConfig,
  defaults,
  onResetToDefault,
  onNavigateRelated,
}: GeneralSettingsProps) {
  return (
    <RegistrySection
      section="general"
      localConfig={localConfig}
      errors={errors}
      onChange={onValueChange}
      originalConfig={originalConfig}
      defaults={defaults}
      onResetToDefault={onResetToDefault}
      onNavigateRelated={onNavigateRelated}
      t={t}
    />
  );
}
