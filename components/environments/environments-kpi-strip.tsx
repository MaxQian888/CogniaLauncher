"use client";

import { useMemo } from "react";
import { Layers, Package, ArrowUpCircle, Scan } from "lucide-react";

import { useLocale } from "@/components/providers/locale-provider";
import type {
  EnvironmentInfo,
  DetectedEnvironment,
  EnvUpdateCheckResult,
} from "@/lib/tauri";
import { cn, formatSize } from "@/lib/utils";

export interface EnvironmentsKpiStripProps {
  environments: EnvironmentInfo[];
  detectedVersions: DetectedEnvironment[];
  updateCheckResults: Record<string, EnvUpdateCheckResult | undefined>;
  className?: string;
  onJumpAll?: () => void;
  onJumpInstalled?: () => void;
  onJumpUpdates?: () => void;
  onJumpDetected?: () => void;
}

interface KpiCardProps {
  testid: string;
  label: string;
  icon: React.ReactNode;
  value: React.ReactNode;
  secondary?: React.ReactNode;
  onClick?: () => void;
  tone?: "default" | "warn" | "danger" | "muted";
  className?: string;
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
}: KpiCardProps) {
  const toneClass =
    tone === "warn"
      ? "border-amber-200 dark:border-amber-900"
      : tone === "danger"
        ? "border-destructive/40"
        : tone === "muted"
          ? "border-muted"
          : "";

  return (
    <div
      data-testid={testid}
      className={cn(
        "rounded-lg border bg-card px-3 py-2.5 transition-colors",
        onClick && "hover:bg-accent/40 cursor-pointer",
        toneClass,
        className,
      )}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={label}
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
}

export function EnvironmentsKpiStrip({
  environments,
  detectedVersions,
  updateCheckResults,
  className,
  onJumpAll,
  onJumpInstalled,
  onJumpUpdates,
  onJumpDetected,
}: EnvironmentsKpiStripProps) {
  const { t } = useLocale();

  const stats = useMemo(() => {
    const totalEnvs = environments.length;
    const availableEnvs = environments.filter((e) => e.available).length;
    const installedVersionsCount = environments.reduce(
      (sum, env) => sum + env.installed_versions.length,
      0,
    );
    const totalSizeBytes = environments.reduce(
      (sum, env) => sum + (env.total_size ?? 0),
      0,
    );
    const updatableCount = Object.values(updateCheckResults).reduce(
      (sum, result) => (result?.isOutdated ? sum + 1 : sum),
      0,
    );
    const detectedCount = detectedVersions.length;
    const mismatchedCount = detectedVersions.reduce((sum, det) => {
      const env = environments.find((e) => e.env_type === det.env_type);
      if (!env?.current_version) return sum;
      return env.current_version === det.version ? sum : sum + 1;
    }, 0);
    return {
      totalEnvs,
      availableEnvs,
      installedVersionsCount,
      totalSizeBytes,
      updatableCount,
      detectedCount,
      mismatchedCount,
    };
  }, [environments, detectedVersions, updateCheckResults]);

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4",
        className,
      )}
      data-testid="environments-kpi-strip"
      aria-label="environments-kpi-strip"
    >
      <KpiCard
        testid="environments-kpi-total"
        label={t("environments.kpi.totalEnvironments")}
        icon={<Layers className="h-3.5 w-3.5" />}
        value={
          <>
            <span>{stats.totalEnvs}</span>
            <span className="text-xs text-muted-foreground">
              · {stats.availableEnvs} {t("environments.available").toLowerCase()}
            </span>
          </>
        }
        onClick={onJumpAll}
      />

      <KpiCard
        testid="environments-kpi-installed"
        label={t("environments.kpi.installedVersions")}
        icon={<Package className="h-3.5 w-3.5" />}
        value={<span>{stats.installedVersionsCount}</span>}
        secondary={
          stats.totalSizeBytes > 0
            ? formatSize(stats.totalSizeBytes)
            : undefined
        }
        onClick={onJumpInstalled}
      />

      <KpiCard
        testid="environments-kpi-updates"
        label={t("environments.kpi.availableUpdates")}
        icon={<ArrowUpCircle className="h-3.5 w-3.5" />}
        tone={stats.updatableCount > 0 ? "warn" : undefined}
        value={
          <span
            className={cn(
              stats.updatableCount > 0 && "text-amber-600 dark:text-amber-400",
            )}
          >
            {stats.updatableCount}
          </span>
        }
        onClick={onJumpUpdates}
      />

      <KpiCard
        testid="environments-kpi-detected"
        label={t("environments.kpi.projectDetections")}
        icon={<Scan className="h-3.5 w-3.5" />}
        value={<span>{stats.detectedCount}</span>}
        secondary={
          stats.mismatchedCount > 0
            ? t("environments.versionMismatch", {
                detected: String(stats.mismatchedCount),
                current: String(stats.detectedCount),
              })
            : undefined
        }
        onClick={onJumpDetected}
      />
    </div>
  );
}
