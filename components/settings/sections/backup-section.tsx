"use client";

import { BackupPolicySettings } from "@/components/settings/backup-policy-settings";
import { BackupSettings } from "@/components/settings/backup-settings";
import { Separator } from "@/components/ui/separator";
import { SectionWrapper } from "./section-wrapper";
import type { ConfigBackedSectionProps } from "./types";

export function BackupSection({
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
    <SectionWrapper id="backup" {...chrome}>
      <BackupPolicySettings
        localConfig={localConfig}
        errors={validationErrors}
        onValueChange={onChange}
        originalConfig={originalConfig}
        defaults={defaults}
        onResetToDefault={onResetToDefault}
        onNavigateRelated={onNavigateRelated}
        t={chrome.t}
      />
      <Separator />
      <BackupSettings t={chrome.t} />
    </SectionWrapper>
  );
}
