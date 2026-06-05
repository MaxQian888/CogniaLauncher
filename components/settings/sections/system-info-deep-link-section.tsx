"use client";

import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PlatformInfo } from "@/lib/tauri";
import { SectionWrapper } from "./section-wrapper";
import type { SectionChromeProps } from "./types";

interface SystemInfoDeepLinkSectionProps extends SectionChromeProps {
  loading: boolean;
  platformInfo: PlatformInfo | null;
  cogniaDir: string | null;
}

/**
 * Read-only summary card. Full SystemInfoCard (with insights, refresh, etc.) lives on
 * /about — this section just shows the 4 most-asked-about facts and deep-links there.
 */
export function SystemInfoDeepLinkSection({
  loading,
  platformInfo,
  cogniaDir,
  ...chrome
}: SystemInfoDeepLinkSectionProps) {
  const osDisplay = platformInfo?.osLongVersion
    ?? (platformInfo?.osVersion
      ? `${platformInfo.os} ${platformInfo.osVersion}`
      : platformInfo?.os);

  const rows = [
    { labelKey: "settings.operatingSystem", value: osDisplay },
    { labelKey: "settings.architecture", value: platformInfo?.arch },
    {
      labelKey: "settings.appVersion",
      value: platformInfo?.appVersion ? `v${platformInfo.appVersion}` : undefined,
    },
    { labelKey: "settings.dataDirectory", value: cogniaDir ?? undefined },
  ];

  return (
    <SectionWrapper
      id="system"
      withReset={false}
      forceNoChanges
      {...chrome}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="flex-1 text-sm text-muted-foreground">
            {chrome.t("settings.systemInfoDeepLinkDesc")}
          </p>
        </div>

        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-sm">
          {rows.map((row) => (
            <div key={row.labelKey} className="contents">
              <dt className="text-muted-foreground">{chrome.t(row.labelKey)}</dt>
              <dd className="truncate font-mono text-xs">
                {loading
                  ? <Skeleton className="h-4 w-32" />
                  : (row.value ?? chrome.t("common.unknown"))}
              </dd>
            </div>
          ))}
        </dl>

        <div>
          <Button asChild variant="secondary" size="sm">
            <Link href="/about#system-info">
              {chrome.t("settings.openAboutPage")}
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </SectionWrapper>
  );
}
