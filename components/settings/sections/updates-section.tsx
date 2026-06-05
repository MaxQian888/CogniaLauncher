"use client";

import type { AppSettings } from "@/lib/stores/settings";
import { UpdateSettings } from "@/components/settings/update-settings";
import { SectionWrapper } from "./section-wrapper";
import type { SectionChromeProps } from "./types";

interface UpdatesSectionProps extends SectionChromeProps {
  appSettings: AppSettings;
  onAppSettingsChange: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => void;
}

export function UpdatesSection({
  appSettings,
  onAppSettingsChange,
  ...chrome
}: UpdatesSectionProps) {
  return (
    <SectionWrapper id="updates" withReset={false} {...chrome}>
      <UpdateSettings
        appSettings={appSettings}
        onValueChange={onAppSettingsChange}
        t={chrome.t}
      />
    </SectionWrapper>
  );
}
