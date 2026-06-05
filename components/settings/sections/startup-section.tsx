"use client";

import { StartupSettings } from "@/components/settings/startup-settings";
import { SectionWrapper } from "./section-wrapper";
import type { ConfigBackedSectionProps } from "./types";

export function StartupSection({
  localConfig,
  validationErrors,
  onChange,
  originalConfig,
  defaults,
  onResetToDefault,
  onNavigateRelated,
  ...chrome
}: ConfigBackedSectionProps) {
  return (
    <SectionWrapper id="startup" {...chrome}>
      <StartupSettings
        localConfig={localConfig}
        errors={validationErrors}
        onValueChange={onChange}
        originalConfig={originalConfig}
        defaults={defaults}
        onResetToDefault={onResetToDefault}
        onNavigateRelated={onNavigateRelated}
        t={chrome.t}
      />
    </SectionWrapper>
  );
}
