"use client";

import { SecuritySettings } from "@/components/settings/security-settings";
import { SectionWrapper } from "./section-wrapper";
import type { ConfigBackedSectionProps } from "./types";

export function SecuritySection({
  localConfig,
  onChange,
  originalConfig,
  defaults,
  onResetToDefault,
  onNavigateRelated,
  ...chrome
}: ConfigBackedSectionProps) {
  return (
    <SectionWrapper id="security" {...chrome}>
      <SecuritySettings
        localConfig={localConfig}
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
