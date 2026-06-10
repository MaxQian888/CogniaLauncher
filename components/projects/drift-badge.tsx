"use client";

import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CheckCircle2, AlertTriangle, CircleDashed, FileQuestion } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import type { ManifestCheckReport } from "@/types/manifest";

interface DriftBadgeProps {
  /** Drift report; null when no manifest has been resolved for the project. */
  report: ManifestCheckReport | null;
  /** Whether the project declares a cognia.toml manifest at all. */
  hasManifest: boolean;
  className?: string;
}

type DriftVariant = "inSync" | "drift" | "notApplied" | "noManifest";

function resolveVariant(
  report: ManifestCheckReport | null,
  hasManifest: boolean,
): DriftVariant {
  if (!hasManifest) return "noManifest";
  if (!report) return "notApplied";
  if (report.drift) return "drift";
  // A manifest exists and there is no drift, but the recorded config hash does
  // not match the lock — the manifest was edited but never applied.
  if (report.config_hash_matched === false) return "notApplied";
  return "inSync";
}

const VARIANT_ICON = {
  inSync: CheckCircle2,
  drift: AlertTriangle,
  notApplied: CircleDashed,
  noManifest: FileQuestion,
} as const;

const VARIANT_CLASS: Record<DriftVariant, string> = {
  inSync:
    "bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300",
  drift:
    "bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800 text-yellow-700 dark:text-yellow-300",
  notApplied:
    "bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300",
  noManifest: "text-muted-foreground",
};

export function DriftBadge({ report, hasManifest, className }: DriftBadgeProps) {
  const { t } = useLocale();
  const variant = resolveVariant(report, hasManifest);
  const Icon = VARIANT_ICON[variant];
  const label = t(`projects.drift.${variant}`);

  const badge = (
    <Badge
      variant="outline"
      className={cn("gap-1.5", VARIANT_CLASS[variant], className)}
      data-testid="drift-badge"
      data-variant={variant}
    >
      <Icon className="h-3 w-3" />
      {label}
    </Badge>
  );

  if (variant !== "drift" || !report) return badge;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>{badge}</span>
      </TooltipTrigger>
      <TooltipContent>
        <div className="space-y-0.5 text-xs">
          {report.missing > 0 && (
            <p>{t("projects.drift.missing", { count: report.missing })}</p>
          )}
          {report.outdated > 0 && (
            <p>{t("projects.drift.outdated", { count: report.outdated })}</p>
          )}
          {report.extraneous > 0 && (
            <p>{t("projects.drift.extraneous", { count: report.extraneous })}</p>
          )}
          {report.config_hash_matched === false && (
            <p>{t("projects.drift.lockMismatch")}</p>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
