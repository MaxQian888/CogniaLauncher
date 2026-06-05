"use client";

import { ArrowRight, ArrowUpCircle, Eye, FolderOpen, Globe, Rocket, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { OutdatedReport } from "@/lib/tauri";
import type { UpgradeMode } from "@/types/environments";
import { cn } from "@/lib/utils";

interface OutdatedRowProps {
  report: OutdatedReport;
  /** Run the upgrade (mode = respect pin precision | bump to latest). */
  onUpgrade: (report: OutdatedReport, mode: UpgradeMode) => void;
  /** Open the pin write-back diff preview (optional affordance). */
  onPreview?: (report: OutdatedReport, mode: UpgradeMode) => void;
  busy?: boolean;
  t: (key: string, params?: Record<string, string | number>) => string;
}

function scopeIcon(sourceType: string | null) {
  switch (sourceType) {
    case "session":
      return <Terminal className="h-3 w-3" />;
    case "global":
      return <Globe className="h-3 w-3" />;
    default:
      return <FolderOpen className="h-3 w-3" />;
  }
}

/**
 * One row of the pin-aware outdated table: pinned spec + source file,
 * current resolution, and the two upgrade targets (within-precision /
 * absolute latest) with their actions.
 */
export function OutdatedRow({
  report,
  onUpgrade,
  onPreview,
  busy,
  t,
}: OutdatedRowProps) {
  const sourceLabel = report.pinSource
    ? report.pinSourcePath
      ? `${report.pinSource} @ ${report.pinSourcePath}`
      : report.pinSource
    : null;

  const upgradeDisabled =
    busy ||
    !report.isOutdatedMatching ||
    !report.newestMatching ||
    report.newestMatching === report.currentResolved;
  const bumpDisabled =
    busy ||
    !report.isOutdatedBump ||
    !report.absoluteLatest ||
    report.absoluteLatest === report.currentResolved;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 p-2 rounded-md border bg-background/50">
      <span className="font-medium text-sm capitalize">{report.envType}</span>

      {report.pinnedSpec && (
        <Badge variant="outline" className="gap-1 font-mono text-[10px]">
          {scopeIcon(report.pinSourceType)}
          {report.pinnedSpec}
        </Badge>
      )}

      {sourceLabel && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="font-mono text-[11px] text-muted-foreground truncate max-w-48">
              {report.pinSource}
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <span className="font-mono text-xs">{sourceLabel}</span>
          </TooltipContent>
        </Tooltip>
      )}

      <div className="flex items-center gap-1.5 min-w-0">
        <Badge variant="outline" className="font-mono text-[10px]">
          {report.currentResolved ?? t("environments.updates.notInstalled")}
        </Badge>
        <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
        <Badge
          variant={report.isOutdatedMatching ? "default" : "secondary"}
          className="font-mono text-[10px]"
        >
          {report.newestMatching ?? "—"}
        </Badge>
        {report.absoluteLatest &&
          report.absoluteLatest !== report.newestMatching && (
            <Badge
              variant="secondary"
              className={cn(
                "font-mono text-[10px]",
                report.isOutdatedBump && "border-violet-300 dark:border-violet-700",
              )}
            >
              {t("environments.updates.bumpTarget")}: {report.absoluteLatest}
            </Badge>
          )}
      </div>

      <div className="flex items-center gap-1.5 ml-auto shrink-0">
        {onPreview && report.pinSource && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={busy}
                onClick={() =>
                  onPreview(report, report.isOutdatedMatching ? "upgrade" : "bump")
                }
                aria-label={t("environments.updates.previewChanges")}
              >
                <Eye className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {t("environments.updates.previewChanges")}
            </TooltipContent>
          </Tooltip>
        )}
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 h-7 text-xs"
          disabled={upgradeDisabled}
          onClick={() => onUpgrade(report, "upgrade")}
        >
          <ArrowUpCircle className="h-3 w-3" />
          {t("environments.updates.upgrade")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 h-7 text-xs"
          disabled={bumpDisabled}
          onClick={() => onUpgrade(report, "bump")}
        >
          <Rocket className="h-3 w-3" />
          {t("environments.updates.bump")}
        </Button>
      </div>
    </div>
  );
}
