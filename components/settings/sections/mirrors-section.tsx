"use client";

import { MirrorsSettings } from "@/components/settings/mirrors-settings";
import { SectionWrapper } from "./section-wrapper";
import type { ConfigBackedSectionProps } from "./types";

export function MirrorsSection({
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
    <SectionWrapper id="mirrors" dataHint="settings-mirrors" {...chrome}>
      <MirrorsSettings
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
