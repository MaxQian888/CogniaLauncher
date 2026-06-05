"use client";

import { PathsSettings } from "@/components/settings/paths-settings";
import { SectionWrapper } from "./section-wrapper";
import type { ConfigBackedSectionProps } from "./types";

export function PathsSection({
  localConfig,
  validationErrors,
  onChange,
  ...chrome
}: ConfigBackedSectionProps) {
  return (
    <SectionWrapper id="paths" {...chrome}>
      <PathsSettings
        localConfig={localConfig}
        errors={validationErrors}
        onValueChange={onChange}
        t={chrome.t}
      />
    </SectionWrapper>
  );
}
