"use client";

import { GeneralSettings } from "@/components/settings/general-settings";
import { SectionWrapper } from "./section-wrapper";
import type { ConfigBackedSectionProps } from "./types";

export function GeneralSection({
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
    <SectionWrapper id="general" {...chrome}>
      <GeneralSettings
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
