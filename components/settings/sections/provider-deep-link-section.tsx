"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import * as tauri from "@/lib/tauri";
import { SectionWrapper } from "./section-wrapper";
import type { SectionChromeProps } from "./types";

interface ProviderDeepLinkSectionProps extends SectionChromeProps {
  /** Saved config to inspect for overrides (mirrors page.tsx 'originalConfig'). */
  savedConfig: Record<string, string>;
}

/**
 * Summary-only card. Full toggle / priority management lives on /providers — this
 * section avoids duplicating the same UI in two places.
 */
export function ProviderDeepLinkSection({
  savedConfig,
  ...chrome
}: ProviderDeepLinkSectionProps) {
  const [providers, setProviders] = useState<tauri.ProviderInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        if (typeof tauri.providerList !== "function") {
          if (!cancelled) setLoading(false);
          return;
        }
        const list = await tauri.providerList();
        if (!cancelled) {
          setProviders(list);
          setLoading(false);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const overrideCount = Object.keys(savedConfig).filter((key) =>
    key.startsWith("providers.") &&
    (key.endsWith(".enabled") || key.endsWith(".priority")),
  ).length;

  const disabledIds = providers.filter((p) => !p.enabled).map((p) => p.id);
  const enabledCount = providers.length - disabledIds.length;

  return (
    <SectionWrapper
      id="provider"
      withReset={false}
      forceNoChanges
      {...chrome}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Package className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="flex-1 text-sm">
            <p className="text-muted-foreground">
              {chrome.t("settings.providerDeepLinkDesc")}
            </p>
            {!loading && providers.length > 0 && (
              <p className="mt-2">
                {chrome.t("settings.providerDeepLinkSummary", {
                  enabled: enabledCount,
                  total: providers.length,
                })}
                {overrideCount > 0 && (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {chrome.t("settings.providerDeepLinkOverrides", {
                      count: overrideCount,
                    })}
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        {!loading && disabledIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {chrome.t("settings.providerDeepLinkDisabledLabel")}
            </span>
            {disabledIds.slice(0, 5).map((id) => (
              <Badge key={id} variant="outline" className="text-xs">
                {id}
              </Badge>
            ))}
            {disabledIds.length > 5 && (
              <span className="text-xs text-muted-foreground">
                +{disabledIds.length - 5}
              </span>
            )}
          </div>
        )}

        <div>
          <Button asChild variant="secondary" size="sm">
            <Link href="/providers">
              {chrome.t("settings.manageProviders")}
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </SectionWrapper>
  );
}
