"use client";

import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Scan,
  AlertTriangle,
  FileCode,
  FileJson,
  Globe,
  TerminalSquare,
  type LucideIcon,
} from "lucide-react";
import {
  formatDetectionSource,
  getDetectionSourceI18nKey,
  isDetectedVersionCompatible,
} from "@/lib/environment-detection";
import type { DetectionCandidate } from "@/types/tauri";

interface DetectedVersionBadgeProps {
  version: string;
  source: string;
  sourceType?: string;
  /** Full path of the file that produced the detection (tooltip detail). */
  sourcePath?: string | null;
  /** All sources that declared a version in the winning directory (selected
   * one first); the extras are shown as "also declared by" alternatives. */
  candidates?: DetectionCandidate[];
  currentVersion?: string | null;
  t: (key: string, params?: Record<string, string | number>) => string;
  compact?: boolean;
}

const SOURCE_ICONS: Record<string, LucideIcon> = {
  local: FileCode,
  manifest: FileJson,
  global: Globe,
  session: TerminalSquare,
};

export function DetectedVersionBadge({
  version,
  source,
  sourceType,
  sourcePath,
  candidates,
  currentVersion,
  t,
  compact = false,
}: DetectedVersionBadgeProps) {
  const formattedSource = formatDetectionSource(source, sourceType);
  // Sources other than the selected one — the alternatives the detection
  // strategy passed over (shown so the choice is transparent).
  const alternatives = (candidates ?? []).filter(
    (candidate) => candidate.source !== source,
  );
  const alternativesNode =
    alternatives.length > 0 ? (
      <div className="mt-1 border-t pt-1">
        <p className="text-xs text-muted-foreground">
          {t("environments.detectionAlsoDeclared")}
        </p>
        {alternatives.map((candidate) => (
          <p key={candidate.source} className="text-xs">
            <span className="font-mono">
              {formatDetectionSource(candidate.source, candidate.source_type)}
            </span>{" "}
            → <span className="font-mono">{candidate.version}</span>
          </p>
        ))}
      </div>
    ) : null;
  const isMismatch =
    currentVersion != null &&
    !isDetectedVersionCompatible(currentVersion, version);
  const SourceIcon = (sourceType && SOURCE_ICONS[sourceType]) || Scan;
  const sourceI18nKey = getDetectionSourceI18nKey(sourceType);
  const sourceLabel = sourceI18nKey ? t(sourceI18nKey) : null;
  // `.nvmrc @ D:\proj` — show where the pin actually came from
  const sourceDetail = sourcePath ? `${formattedSource} @ ${sourcePath}` : formattedSource;

  const Icon = isMismatch ? AlertTriangle : SourceIcon;

  if (compact) {
    const badge = (
      <Badge
        variant="outline"
        className={
          isMismatch
            ? "gap-1.5 bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800 text-yellow-700 dark:text-yellow-300"
            : "gap-1.5 bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300"
        }
      >
        <Icon className="h-3 w-3" />
        {t("environments.detected")}: {version}
      </Badge>
    );

    if (!sourceLabel && !alternativesNode) return badge;

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span>{badge}</span>
        </TooltipTrigger>
        <TooltipContent>
          {sourceLabel && (
            <p className="text-xs">
              {sourceLabel}: <span className="font-mono">{sourceDetail}</span>
            </p>
          )}
          {alternativesNode}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div className="space-y-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant="outline"
            className={
              isMismatch
                ? "gap-1.5 px-3 py-1.5 bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800 text-yellow-700 dark:text-yellow-300"
                : "gap-1.5 px-3 py-1.5 bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300"
            }
          >
            <Icon
              className={
                isMismatch
                  ? "h-3.5 w-3.5 text-yellow-600 dark:text-yellow-400"
                  : "h-3.5 w-3.5 text-green-600 dark:text-green-400"
              }
            />
            {t("environments.detected")}: {version} ({formattedSource})
          </Badge>
        </TooltipTrigger>
        {(sourceLabel || alternativesNode) && (
          <TooltipContent>
            {sourceLabel && (
              <p className="text-xs">
                {sourceLabel}
                {sourcePath && (
                  <>
                    {": "}
                    <span className="font-mono">{sourceDetail}</span>
                  </>
                )}
              </p>
            )}
            {alternativesNode}
          </TooltipContent>
        )}
      </Tooltip>
      {isMismatch && (
        <p className="text-xs text-yellow-600 dark:text-yellow-400">
          {t("environments.versionMismatch", { detected: version, current: currentVersion ?? "" })}
        </p>
      )}
    </div>
  );
}
