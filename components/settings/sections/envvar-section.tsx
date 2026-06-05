"use client";

import type { AppSettings } from "@/lib/stores/settings";
import { EnvVarSettings } from "@/components/settings/envvar-settings";
import { SectionWrapper } from "./section-wrapper";
import type { SectionChromeProps } from "./types";

interface EnvVarSectionProps extends SectionChromeProps {
  appSettings: AppSettings;
  onAppSettingsChange: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => void;
}

export function EnvVarSection({
  appSettings,
  onAppSettingsChange,
  ...chrome
}: EnvVarSectionProps) {
  return (
    <SectionWrapper id="envvar" withReset={false} {...chrome}>
      <EnvVarSettings
        appSettings={appSettings}
        onValueChange={onAppSettingsChange}
        t={chrome.t}
      />
    </SectionWrapper>
  );
}
