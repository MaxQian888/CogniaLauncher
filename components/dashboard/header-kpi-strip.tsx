"use client";

import { useMemo } from "react";
import {
  ArrowUpCircle,
  HardDrive,
  Layers,
  Package,
  ShieldCheck,
} from "lucide-react";
import {
  DashboardMetricGrid,
  DashboardMetricItem,
} from "@/components/dashboard/dashboard-primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/components/providers/locale-provider";
import { formatSize, cn } from "@/lib/utils";
import type { DashboardPresentationDensity } from "@/lib/stores/dashboard";

interface HeaderKpiStripProps {
  activeEnvs: number;
  totalEnvs: number;
  totalPackages: number;
  updatesAvailable: number;
  healthScore: number | null;
  healthIssueCount: number;
  cacheBytes: number | null;
  isLoading?: boolean;
  density?: DashboardPresentationDensity;
  className?: string;
}

function resolveHealthToneClass(score: number | null): string {
  if (score === null) return "text-muted-foreground";
  if (score >= 90) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 70) return "text-amber-600 dark:text-amber-400";
  return "text-destructive";
}

function resolveUpdatesToneClass(count: number): string {
  if (count === 0) return "text-muted-foreground";
  if (count >= 10) return "text-destructive";
  return "text-amber-600 dark:text-amber-400";
}

const ITEM_CLASS_BY_DENSITY: Record<DashboardPresentationDensity, string> = {
  compact: "px-2.5 py-1.5",
  comfortable: "px-3 py-2.5",
  spacious: "px-4 py-3.5",
};

const VALUE_CLASS_BY_DENSITY: Record<DashboardPresentationDensity, string> = {
  compact: "text-base",
  comfortable: "text-lg",
  spacious: "text-xl",
};

export function HeaderKpiStrip({
  activeEnvs,
  totalEnvs,
  totalPackages,
  updatesAvailable,
  healthScore,
  healthIssueCount,
  cacheBytes,
  isLoading = false,
  density = "comfortable",
  className,
}: HeaderKpiStripProps) {
  const { t } = useLocale();
  const itemClass = ITEM_CLASS_BY_DENSITY[density];
  const valueClass = VALUE_CLASS_BY_DENSITY[density];

  const healthToneClass = useMemo(() => resolveHealthToneClass(healthScore), [healthScore]);
  const updatesToneClass = useMemo(() => resolveUpdatesToneClass(updatesAvailable), [updatesAvailable]);

  if (isLoading) {
    return (
      <DashboardMetricGrid
        columns={5}
        className={cn("dashboard-header-kpi-strip", className)}
        data-testid="dashboard-header-kpi-strip"
        data-state="loading"
      >
        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className={cn("rounded-lg border", itemClass)}
          >
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-1.5 h-6 w-12" />
          </div>
        ))}
      </DashboardMetricGrid>
    );
  }

  const environmentsLabel =
    totalEnvs > 0 && activeEnvs !== totalEnvs
      ? `${activeEnvs} / ${totalEnvs}`
      : `${activeEnvs}`;

  const healthAriaLabel =
    healthScore === null
      ? t("dashboard.kpi.health")
      : `${t("dashboard.kpi.health")} ${t("dashboard.kpi.healthDelta", {
          score: healthScore,
        })}${
          healthIssueCount > 0
            ? `; ${t("dashboard.widgets.healthIssues", { count: healthIssueCount })}`
            : ""
        }`;

  return (
    <DashboardMetricGrid
      columns={5}
      className={cn("dashboard-header-kpi-strip", className)}
      data-testid="dashboard-header-kpi-strip"
    >
      <DashboardMetricItem
        className={itemClass}
        label={t("dashboard.kpi.environments")}
        icon={<Layers className="h-3.5 w-3.5" />}
        value={
          <span className={cn(valueClass, "tabular-nums")}>{environmentsLabel}</span>
        }
        data-testid="dashboard-kpi-environments"
        aria-label={`${t("dashboard.kpi.environments")}: ${environmentsLabel}`}
      />
      <DashboardMetricItem
        className={itemClass}
        label={t("dashboard.kpi.packages")}
        icon={<Package className="h-3.5 w-3.5" />}
        value={
          <span className={cn(valueClass, "tabular-nums")}>{totalPackages}</span>
        }
        data-testid="dashboard-kpi-packages"
        aria-label={`${t("dashboard.kpi.packages")}: ${totalPackages}`}
      />
      <DashboardMetricItem
        className={itemClass}
        label={t("dashboard.kpi.updates")}
        icon={<ArrowUpCircle className="h-3.5 w-3.5" />}
        value={
          <span className={cn(valueClass, "tabular-nums", updatesToneClass)}>
            {updatesAvailable}
          </span>
        }
        data-testid="dashboard-kpi-updates"
        aria-label={t("dashboard.kpi.updatesDelta", { count: updatesAvailable })}
      />
      <DashboardMetricItem
        className={itemClass}
        label={t("dashboard.kpi.health")}
        icon={<ShieldCheck className="h-3.5 w-3.5" />}
        value={
          <span className={cn(valueClass, "tabular-nums", healthToneClass)}>
            {healthScore === null ? "—" : healthScore}
          </span>
        }
        data-testid="dashboard-kpi-health"
        aria-label={healthAriaLabel}
      />
      <DashboardMetricItem
        className={cn(itemClass, "hidden sm:block")}
        label={t("dashboard.kpi.cache")}
        icon={<HardDrive className="h-3.5 w-3.5" />}
        value={
          <span className={cn(valueClass, "tabular-nums text-foreground")}>
            {cacheBytes === null ? "—" : formatSize(cacheBytes)}
          </span>
        }
        data-testid="dashboard-kpi-cache"
        aria-label={`${t("dashboard.kpi.cache")}: ${cacheBytes === null ? "—" : formatSize(cacheBytes)}`}
      />
    </DashboardMetricGrid>
  );
}
