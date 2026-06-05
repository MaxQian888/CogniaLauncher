"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FilterChip } from "@/components/ui/filter-chip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import { usePackageStore } from "@/lib/stores/packages";
import type { ChipStatusKey, ChipCollectionKey } from "@/types/packages";
import type { InstalledPackage, ProviderInfo } from "@/lib/tauri";
import { isPackageSurfaceProvider } from "@/lib/constants/providers";

const STATUS_CHIPS: ChipStatusKey[] = [
  "installed",
  "not-installed",
  "has-updates",
  "deprecated",
  "yanked",
];

const COLLECTION_CHIPS: ChipCollectionKey[] = [
  "pinned",
  "bookmarked",
  "recently-installed",
];

const HOT_LICENSES = ["MIT", "Apache-2.0", "GPL-3.0", "BSD-3-Clause", "ISC"];

const STATUS_LABEL_KEY: Record<ChipStatusKey, string> = {
  installed: "packages.chip.installed",
  "not-installed": "packages.chip.notInstalled",
  "has-updates": "packages.chip.hasUpdates",
  deprecated: "packages.chip.deprecated",
  yanked: "packages.chip.yanked",
};

const COLLECTION_LABEL_KEY: Record<ChipCollectionKey, string> = {
  pinned: "packages.chip.pinned",
  bookmarked: "packages.chip.bookmarked",
  "recently-installed": "packages.chip.recentlyInstalled",
};

export interface ChipFilterBarProps {
  installedPackages: InstalledPackage[];
  providers: ProviderInfo[];
  className?: string;
}

export function ChipFilterBar({
  installedPackages,
  providers,
  className,
}: ChipFilterBarProps) {
  const { t } = useLocale();
  const activeChips = usePackageStore((s) => s.activeChips);
  const toggleStatusChip = usePackageStore((s) => s.toggleStatusChip);
  const toggleProviderChip = usePackageStore((s) => s.toggleProviderChip);
  const toggleCollectionChip = usePackageStore((s) => s.toggleCollectionChip);
  const toggleLicenseChip = usePackageStore((s) => s.toggleLicenseChip);
  const clearChips = usePackageStore((s) => s.clearChips);

  const topProviders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const pkg of installedPackages) {
      counts.set(pkg.provider, (counts.get(pkg.provider) ?? 0) + 1);
    }
    const surfaceProviderIds = new Set(
      providers.filter(isPackageSurfaceProvider).map((p) => p.id),
    );
    const ranked = [...counts.entries()]
      .filter(([provider]) => surfaceProviderIds.has(provider))
      .sort(([, a], [, b]) => b - a);
    return {
      top: ranked.slice(0, 5).map(([provider, count]) => ({ provider, count })),
      rest: ranked.slice(5).map(([provider, count]) => ({ provider, count })),
    };
  }, [installedPackages, providers]);

  const totalActiveChips =
    activeChips.status.length +
    activeChips.providers.length +
    activeChips.collections.length +
    activeChips.licenses.length;

  return (
    <div
      className={cn("flex flex-wrap items-center gap-1.5", className)}
      data-testid="packages-chip-filter-bar"
    >
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {t("packages.chip.status")}
      </span>
      {STATUS_CHIPS.map((chip) => (
        <FilterChip
          showCloseIconWhenActive
          key={chip}
          testid={`chip-status-${chip}`}
          active={activeChips.status.includes(chip)}
          onClick={() => toggleStatusChip(chip)}
        >
          {t(STATUS_LABEL_KEY[chip])}
        </FilterChip>
      ))}

      <span className="ml-3 text-[11px] uppercase tracking-wide text-muted-foreground">
        {t("packages.chip.provider")}
      </span>
      {topProviders.top.map(({ provider, count }) => (
        <FilterChip
          showCloseIconWhenActive
          key={provider}
          testid={`chip-provider-${provider}`}
          active={activeChips.providers.includes(provider)}
          onClick={() => toggleProviderChip(provider)}
        >
          {provider}
          <Badge variant="outline" className="ml-1 h-4 px-1 text-[10px]">
            {count}
          </Badge>
        </FilterChip>
      ))}
      {topProviders.rest.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-7 rounded-full px-2.5 text-xs">
              {t("packages.chip.more")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
            {topProviders.rest.map(({ provider, count }) => (
              <DropdownMenuItem
                key={provider}
                onSelect={() => toggleProviderChip(provider)}
                data-active={activeChips.providers.includes(provider)}
              >
                <span className="flex-1 truncate">{provider}</span>
                <Badge variant="outline" className="ml-2 h-4 px-1 text-[10px]">
                  {count}
                </Badge>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <span className="ml-3 text-[11px] uppercase tracking-wide text-muted-foreground">
        {t("packages.chip.collection")}
      </span>
      {COLLECTION_CHIPS.map((chip) => (
        <FilterChip
          showCloseIconWhenActive
          key={chip}
          testid={`chip-collection-${chip}`}
          active={activeChips.collections.includes(chip)}
          onClick={() => toggleCollectionChip(chip)}
        >
          {t(COLLECTION_LABEL_KEY[chip])}
        </FilterChip>
      ))}

      <span className="ml-3 text-[11px] uppercase tracking-wide text-muted-foreground">
        {t("packages.chip.license")}
      </span>
      {HOT_LICENSES.map((license) => (
        <FilterChip
          showCloseIconWhenActive
          key={license}
          testid={`chip-license-${license}`}
          active={activeChips.licenses.includes(license)}
          onClick={() => toggleLicenseChip(license)}
        >
          {license}
        </FilterChip>
      ))}

      {totalActiveChips > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 text-xs text-muted-foreground"
          onClick={clearChips}
          data-testid="chip-clear-all"
        >
          {t("packages.chip.clearAll", { count: totalActiveChips })}
        </Button>
      )}
    </div>
  );
}
