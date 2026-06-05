"use client";

import { useMemo } from "react";
import {
  Package as PackageIcon,
  ArrowUpCircle,
  AlertTriangle,
  Activity,
  HardDrive,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { useLocale } from "@/components/providers/locale-provider";
import type { InstalledPackage, UpdateInfo, ProviderInfo } from "@/lib/tauri";
import { isPackageSurfaceProvider } from "@/lib/constants/providers";

export interface PackagesKpiStripProps {
  installedPackages: InstalledPackage[];
  updates: UpdateInfo[];
  providers: ProviderInfo[];
  pinnedCount: number;
  bookmarkedCount: number;
  className?: string;
  onJumpInstalled?: () => void;
  onJumpUpdates?: () => void;
  onJumpDeprecated?: () => void;
  onJumpRecent?: () => void;
}

const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function classifyUpdateChangeType(update: UpdateInfo): 'major' | 'minor' | 'patch' | 'other' {
  const type = (update.update_type ?? '').toLowerCase();
  if (type.includes('major')) return 'major';
  if (type.includes('minor')) return 'minor';
  if (type.includes('patch')) return 'patch';
  return 'other';
}

function countByProvider(packages: InstalledPackage[]): Array<{ provider: string; count: number }> {
  const map = new Map<string, number>();
  for (const pkg of packages) {
    map.set(pkg.provider, (map.get(pkg.provider) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([provider, count]) => ({ provider, count }))
    .sort((a, b) => b.count - a.count);
}

function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function KpiCard({
  testid,
  label,
  icon,
  value,
  secondary,
  onClick,
  tone,
  className,
  ariaLabel,
}: {
  testid: string;
  label: string;
  icon: React.ReactNode;
  value: React.ReactNode;
  secondary?: React.ReactNode;
  onClick?: () => void;
  tone?: "default" | "warn" | "danger" | "muted";
  className?: string;
  ariaLabel?: string;
}) {
  const toneClass =
    tone === "warn"
      ? "border-amber-200 dark:border-amber-900"
      : tone === "danger"
        ? "border-destructive/40"
        : tone === "muted"
          ? "border-muted"
          : "";
  const Content = (
    <div
      className={cn(
        "rounded-lg border bg-card px-3 py-2.5 transition-colors",
        onClick && "hover:bg-accent/40 cursor-pointer",
        toneClass,
        className,
      )}
      data-testid={testid}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel ?? label}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 flex items-baseline gap-2 text-lg font-semibold leading-none tabular-nums">
        {value}
      </div>
      {secondary ? (
        <div className="mt-2 text-[11px] text-muted-foreground">{secondary}</div>
      ) : null}
    </div>
  );
  return Content;
}

function StackedProviderBar({
  segments,
  totalLabel,
}: {
  segments: Array<{ provider: string; count: number }>;
  totalLabel: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.count, 0);
  if (total === 0) {
    return <div className="text-[11px] text-muted-foreground">{totalLabel}</div>;
  }
  const palette = [
    "bg-blue-500",
    "bg-emerald-500",
    "bg-amber-500",
    "bg-rose-500",
    "bg-violet-500",
    "bg-cyan-500",
  ];
  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
        {segments.slice(0, 6).map((seg, idx) => {
          const widthPct = (seg.count / total) * 100;
          return (
            <Tooltip key={seg.provider}>
              <TooltipTrigger asChild>
                <div
                  className={cn(palette[idx % palette.length], "h-full")}
                  style={{ width: `${widthPct}%` }}
                />
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {seg.provider}: {seg.count}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </TooltipProvider>
  );
}

export function PackagesKpiStrip({
  installedPackages,
  updates,
  providers,
  pinnedCount,
  bookmarkedCount,
  className,
  onJumpInstalled,
  onJumpUpdates,
  onJumpDeprecated,
  onJumpRecent,
}: PackagesKpiStripProps) {
  const { t } = useLocale();

  const providerSegments = useMemo(
    () => countByProvider(installedPackages),
    [installedPackages],
  );

  const activeProviderCount = useMemo(
    () => providers.filter((p) => p.enabled && isPackageSurfaceProvider(p)).length,
    [providers],
  );

  const updateCounts = useMemo(() => {
    let major = 0, minor = 0, patch = 0, other = 0;
    for (const u of updates) {
      const type = classifyUpdateChangeType(u);
      if (type === 'major') major += 1;
      else if (type === 'minor') minor += 1;
      else if (type === 'patch') patch += 1;
      else other += 1;
    }
    return { major, minor, patch, other };
  }, [updates]);

  const recentCount = useMemo(() => {
    // Window is anchored to the current render time. Recomputing once per
    // `installedPackages` change keeps the figure accurate without a timer.
    // eslint-disable-next-line react-hooks/purity
    const now = Date.now();
    return installedPackages.reduce((sum, pkg) => {
      const ts = parseTimestamp(pkg.installed_at);
      return ts !== null && now - ts < RECENT_WINDOW_MS ? sum + 1 : sum;
    }, 0);
  }, [installedPackages]);

  const enabledHealthyProviders = useMemo(
    () => providers.filter((p) => p.enabled && isPackageSurfaceProvider(p)).length,
    [providers],
  );
  const totalProviders = providers.filter(isPackageSurfaceProvider).length;

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4",
        className,
      )}
      data-testid="metrics-strip"
      aria-label="packages-kpi-strip"
    >
      {/* Card 1: Installed total + provider distribution */}
      <KpiCard
        testid="packages-kpi-installed"
        label={t("packages.kpi.installedLabel")}
        icon={<PackageIcon className="h-3.5 w-3.5" />}
        value={
          <>
            <span className="text-lg">{installedPackages.length}</span>
            <span className="text-xs text-muted-foreground">
              · {t("packages.kpi.acrossProviders", { count: activeProviderCount })}
            </span>
          </>
        }
        secondary={
          <StackedProviderBar
            segments={providerSegments}
            totalLabel={t("packages.kpi.noProvidersYet")}
          />
        }
        onClick={onJumpInstalled}
      />

      {/* Card 2: Updates + severity */}
      <KpiCard
        testid="packages-kpi-updates"
        label={t("packages.kpi.updatesLabel")}
        icon={<ArrowUpCircle className="h-3.5 w-3.5" />}
        tone={updates.length > 0 ? "warn" : undefined}
        value={
          <>
            <span
              className={cn(
                "text-lg",
                updates.length > 0 && "text-amber-600 dark:text-amber-400",
              )}
            >
              {updates.length}
            </span>
            {updates.length > 0 ? (
              <span className="text-xs text-muted-foreground">
                ·{" "}
                {[
                  updateCounts.major ? `${updateCounts.major}M` : null,
                  updateCounts.minor ? `${updateCounts.minor}m` : null,
                  updateCounts.patch ? `${updateCounts.patch}p` : null,
                ]
                  .filter(Boolean)
                  .join(" / ") || t("packages.kpi.otherShort")}
              </span>
            ) : null}
          </>
        }
        secondary={
          updates.length > 0
            ? t("packages.kpi.updatesSeverity", {
                major: updateCounts.major,
                minor: updateCounts.minor,
                patch: updateCounts.patch,
              })
            : t("packages.kpi.allUpToDate")
        }
        onClick={onJumpUpdates}
      />

      {/* Card 3: Deprecated / yanked / security */}
      <KpiCard
        testid="packages-kpi-deprecated"
        label={t("packages.kpi.healthLabel")}
        icon={<AlertTriangle className="h-3.5 w-3.5" />}
        value={
          <>
            <span className="text-lg text-muted-foreground">—</span>
            <span className="text-xs text-muted-foreground">
              {t("packages.kpi.healthPlaceholder")}
            </span>
          </>
        }
        secondary={
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="cursor-help text-[11px] text-muted-foreground">
                  {t("packages.kpi.healthAwaitingBackend")}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs">
                {t("packages.kpi.healthAwaitingBackendTooltip")}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        }
        tone="muted"
        onClick={onJumpDeprecated}
      />

      {/* Card 4: Recently installed + total disk + provider health */}
      <KpiCard
        testid="packages-kpi-recent"
        label={t("packages.kpi.recentLabel")}
        icon={<Activity className="h-3.5 w-3.5" />}
        value={
          <>
            <span className="text-lg">{recentCount}</span>
            <span className="text-xs text-muted-foreground">
              · {t("packages.kpi.last7Days")}
            </span>
          </>
        }
        secondary={
          <div className="flex items-center gap-2">
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center gap-1 cursor-help text-[11px] text-muted-foreground">
                    <HardDrive className="h-3 w-3" />
                    —
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                  {t("packages.kpi.diskAwaitingBackend")}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <span className="text-[11px] text-muted-foreground">·</span>
            <span className="text-[11px] text-muted-foreground">
              {t("packages.kpi.providerHealth", {
                healthy: enabledHealthyProviders,
                total: totalProviders,
              })}
            </span>
          </div>
        }
        onClick={onJumpRecent}
       />

      <span className="sr-only" data-testid="packages-kpi-bookmarks">
        {t("packages.kpi.metaBookmarked", { count: bookmarkedCount })}
      </span>
      <span className="sr-only" data-testid="packages-kpi-pinned">
        {t("packages.kpi.metaPinned", { count: pinnedCount })}
      </span>
    </div>
  );
}
