"use client";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import type {
  LogsWorkspaceOverviewMetric,
  LogsWorkspaceAttention,
  LogsWorkspaceActionSummary,
  LogsWorkspaceTone,
} from "@/lib/log-workspace";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { LogFrequencySparkline } from "./log-frequency-sparkline";

interface LogStatsStripProps {
  metrics: LogsWorkspaceOverviewMetric[];
  attention: LogsWorkspaceAttention[];
  latestAction: LogsWorkspaceActionSummary | null;
  loading: boolean;
  /** When true, render the realtime frequency sparkline (defaults to true) */
  showSparkline?: boolean;
}

const TONE_TEXT_CLASSES: Record<LogsWorkspaceTone, string> = {
  default: "text-foreground",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-destructive",
};

const TONE_DOT_CLASSES: Record<LogsWorkspaceTone, string> = {
  default: "bg-muted-foreground/50",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-destructive",
};

const ATTENTION_CARD_TONE_CLASSES: Record<
  Exclude<LogsWorkspaceTone, "default">,
  string
> = {
  success: "border-emerald-500/40 bg-emerald-500/5",
  warning: "border-amber-500/40 bg-amber-500/5",
  danger: "border-destructive/40 bg-destructive/5",
};

export function LogStatsStrip({
  metrics,
  attention,
  latestAction,
  loading,
  showSparkline = true,
}: LogStatsStripProps) {
  const { t } = useLocale();
  const hasDetails = attention.length > 0 || latestAction !== null;
  const hasAttention = attention.length > 0;

  if (loading) {
    return (
      <div
        className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
        data-testid="logs-stats-strip"
        aria-busy="true"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "flex flex-1 items-center gap-2 min-w-0",
              i > 0 && "border-l pl-3",
            )}
          >
            <Skeleton className="h-2.5 w-2.5 shrink-0 rounded-full" />
            <div className="flex flex-col gap-1 min-w-0">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 sm:gap-3"
      data-testid="logs-stats-strip"
    >
      <div className="flex flex-1 flex-wrap items-stretch gap-2 sm:gap-3 min-w-0">
        {metrics.map((metric, index) => {
          const tone = metric.tone ?? "default";
          return (
            <section
              key={metric.id}
              data-testid={`logs-stats-metric-${metric.id}`}
              data-tone={tone}
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2 basis-[42%] sm:basis-0",
                index > 0 && "sm:border-l sm:pl-3",
              )}
            >
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full",
                  TONE_DOT_CLASSES[tone],
                )}
                aria-hidden
              />
              <div className="min-w-0 flex flex-col leading-tight">
                <span className="text-[11px] text-muted-foreground truncate">
                  {metric.label}
                </span>
                <span
                  className={cn(
                    "text-sm font-semibold tabular-nums truncate",
                    TONE_TEXT_CLASSES[tone],
                  )}
                  title={metric.detail ? `${metric.value} — ${metric.detail}` : metric.value}
                >
                  {metric.value}
                </span>
              </div>
            </section>
          );
        })}
      </div>

      {showSparkline ? (
        <LogFrequencySparkline className="hidden md:inline-flex shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : null}

      {hasDetails ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-8 shrink-0 gap-1.5 px-2 text-xs",
                hasAttention
                  ? "text-amber-700 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-400"
                  : "text-muted-foreground",
              )}
              aria-label={t("logs.kpiStrip.viewDetails")}
              data-testid="logs-stats-details-trigger"
            >
              <Info className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {t("logs.kpiStrip.viewDetails")}
              </span>
              {hasAttention ? (
                <Badge
                  variant="outline"
                  className="ml-1 h-4 px-1 text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                >
                  {attention.length}
                </Badge>
              ) : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-80 max-w-[calc(100vw-2rem)] p-3 space-y-3"
          >
            {hasAttention ? (
              <section
                className="space-y-2"
                data-testid="logs-stats-attention-section"
              >
                <p className="text-xs font-medium text-muted-foreground">
                  {t("logs.kpiStrip.attention")}
                </p>
                <ul className="space-y-2">
                  {attention.map((item) => (
                    <li
                      key={item.id}
                      className={cn(
                        "rounded-md border px-3 py-2",
                        ATTENTION_CARD_TONE_CLASSES[item.tone],
                      )}
                    >
                      <p className="text-sm font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {latestAction ? (
              <section
                data-testid="logs-result-summary"
                className={cn(
                  "rounded-md border px-3 py-2",
                  ATTENTION_CARD_TONE_CLASSES[latestAction.tone],
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t("logs.kpiStrip.latestAction")}
                  </p>
                  <Badge variant="outline" className="text-[10px]">
                    {latestAction.statusLabel}
                  </Badge>
                </div>
                <p className="mt-2 text-sm font-medium text-foreground/90">
                  {latestAction.title}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {latestAction.description}
                </p>
                {latestAction.detail ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {latestAction.detail}
                  </p>
                ) : null}
              </section>
            ) : null}
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
