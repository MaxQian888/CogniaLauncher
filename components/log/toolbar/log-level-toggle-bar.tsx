"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ALL_LEVELS, LEVEL_LABELS, LEVEL_STYLES } from "@/lib/constants/log";
import type { LogLevel } from "@/types/log";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";

interface LogLevelToggleBarProps {
  /** Currently selected levels (multi-select) */
  value: LogLevel[];
  /** Toggle a single level on/off */
  onToggle: (level: LogLevel) => void;
  /** Per-level counts to display next to each chip */
  counts: Record<LogLevel, number>;
  /** Render compactly without per-chip count when true */
  compact?: boolean;
  className?: string;
}

/**
 * 5-chip inline toggle bar replacing the legacy dropdown level filter.
 * Each chip displays the level label, count, and uses the level indicator
 * color when active. Click toggles the level filter.
 */
export function LogLevelToggleBar({
  value,
  onToggle,
  counts,
  compact = false,
  className,
}: LogLevelToggleBarProps) {
  const { t } = useLocale();

  return (
    <ToggleGroup
      type="multiple"
      value={value}
      spacing={4}
      size="sm"
      variant="outline"
      data-testid="log-level-toggle-bar"
      aria-label={t("logs.logLevels")}
      className={cn("flex-wrap", className)}
    >
      {ALL_LEVELS.map((level) => {
        const isActive = value.includes(level);
        const style = LEVEL_STYLES[level];
        return (
          <ToggleGroupItem
            key={level}
            value={level}
            data-testid={`log-level-chip-${level}`}
            data-active={isActive ? "true" : "false"}
            onClick={(event) => {
              event.preventDefault();
              onToggle(level);
            }}
            aria-pressed={isActive}
            aria-label={`${level.toUpperCase()} (${counts[level] ?? 0})`}
            className={cn(
              "h-7 gap-1.5 px-2 text-[11px] font-semibold uppercase tabular-nums transition",
              isActive ? style.className : "text-muted-foreground",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                isActive ? style.indicator : "bg-muted-foreground/40",
              )}
            />
            <span>{LEVEL_LABELS[level]}</span>
            {!compact ? (
              <span
                className={cn(
                  "ml-0.5 rounded-sm px-1 text-[10px] font-medium",
                  isActive
                    ? "bg-background/60 text-foreground/80"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {counts[level] ?? 0}
              </span>
            ) : null}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
