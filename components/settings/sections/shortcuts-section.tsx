"use client";

import { ShortcutSettings } from "@/components/settings/shortcut-settings";
import { SectionWrapper } from "./section-wrapper";
import type { ConfigBackedSectionProps } from "./types";

export function ShortcutsSection({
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
    <SectionWrapper id="shortcuts" {...chrome}>
      <ShortcutSettings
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
