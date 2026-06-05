"use client";

import type { AppSettings } from "@/lib/stores/settings";
import { TraySettings } from "@/components/settings/tray-settings";
import { SectionWrapper } from "./section-wrapper";
import type { SectionChromeProps } from "./types";

interface TraySectionProps extends SectionChromeProps {
  appSettings: AppSettings;
  onAppSettingsChange: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => void;
}

export function TraySection({
  appSettings,
  onAppSettingsChange,
  ...chrome
}: TraySectionProps) {
  return (
    <SectionWrapper id="tray" withReset={false} {...chrome}>
      <TraySettings
        appSettings={appSettings}
        onValueChange={onAppSettingsChange}
        t={chrome.t}
      />
    </SectionWrapper>
  );
}
