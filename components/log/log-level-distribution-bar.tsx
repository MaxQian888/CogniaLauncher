"use client";

import { useMemo } from "react";
import { useLogStore } from "@/lib/stores/log";
import { ALL_LEVELS, LEVEL_LABELS, LEVEL_STYLES } from "@/lib/constants/log";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";
import type { LogLevel } from "@/types/log";

interface LogLevelDistributionBarProps {
  className?: string;
  /** Hide when total count is below this threshold (default 1) */
  minTotal?: number;
}

/**
 * Horizontal stacked bar showing per-level percentage of the current log
 * buffer. Clicking a segment toggles the corresponding level filter.
 */
export function LogLevelDistributionBar({
  className,
  minTotal = 1,
}: LogLevelDistributionBarProps) {
  const { t } = useLocale();
  const counts = useLogStore((state) => state._logCounts);
  const filterLevels = useLogStore((state) => state.filter.levels);
  const toggleLevel = useLogStore((state) => state.toggleLevel);

  const total = useMemo(
    () => ALL_LEVELS.reduce((sum, level) => sum + (counts[level] ?? 0), 0),
    [counts],
  );

  if (total < minTotal) {
    return null;
  }

  return (
    <div
      data-testid="log-level-distribution-bar"
      role="group"
      aria-label={t("logs.distribution.show")}
      className={cn(
        "flex h-6 w-full overflow-hidden rounded-md border bg-muted",
        className,
      )}
    >
      {ALL_LEVELS.map((level) => {
        const value = counts[level] ?? 0;
        if (value === 0) return null;
        const percent = (value / total) * 100;
        const isFiltered = filterLevels.includes(level);
        return (
          <button
            key={level}
            type="button"
            onClick={() => toggleLevel(level)}
            data-testid={`log-distribution-segment-${level}`}
            aria-label={`${level.toUpperCase()} ${value} (${percent.toFixed(0)}%)`}
            aria-pressed={isFiltered}
            className={cn(
              "relative flex h-full items-center justify-center overflow-hidden text-[10px] font-semibold uppercase text-white transition-opacity",
              LEVEL_STYLES[level as LogLevel].indicator,
              isFiltered ? "opacity-100" : "opacity-40 hover:opacity-70",
            )}
            style={{ width: `${percent}%` }}
            title={`${LEVEL_LABELS[level as LogLevel]} ${value} · ${percent.toFixed(1)}%`}
          >
            {percent >= 8 ? (
              <span className="px-1 tracking-tight">
                {LEVEL_LABELS[level as LogLevel]} {percent.toFixed(0)}%
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
