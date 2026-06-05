"use client";

import { RegistrySection } from "./registry-section";
import type { SettingsDefaults } from "@/types/settings";

interface StartupSettingsProps {
  localConfig: Record<string, string>;
  errors: Record<string, string | null>;
  onValueChange: (key: string, value: string) => void;
  t: (key: string) => string;
  originalConfig?: Record<string, string>;
  defaults?: SettingsDefaults;
  onResetToDefault?: (key: string) => void;
  onNavigateRelated?: (key: string) => void;
}

/** Registry-driven startup section: rows are generated from SETTINGS_REGISTRY. */
export function StartupSettings({
  localConfig,
  errors,
  onValueChange,
  t,
  originalConfig,
  defaults,
  onResetToDefault,
  onNavigateRelated,
}: StartupSettingsProps) {
  return (
    <RegistrySection
      section="startup"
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
