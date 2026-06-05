"use client";

import { useCallback, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocale } from "@/components/providers/locale-provider";
import { KNOWN_TARGETS } from "@/lib/constants/log";
import { formatDateTimeInput, parseDateTimeInput } from "@/lib/log";
import { cn } from "@/lib/utils";
import type { LogFilter, LogFilterPreset } from "@/types/log";

type TimeRangePreset = "all" | "1h" | "24h" | "7d" | "custom";

const MIN_SCAN_LINES = 1_000;
const MAX_SCAN_LINES = 200_000;
const SCAN_LINE_PRESETS = [5_000, 20_000, 50_000] as const;

interface LogAdvancedFilterSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filter: LogFilter;
  onFilterChange: (filter: Partial<LogFilter>) => void;
  onTimeRangeChange: (
    startTime: number | null,
    endTime: number | null,
  ) => void;
  showBookmarksOnly: boolean;
  onShowBookmarksOnlyChange: (show: boolean) => void;
  showBookmarksToggle?: boolean;
  showQueryScanLimit?: boolean;
  showMaxLogs?: boolean;
  maxLogs: number;
  onMaxLogsChange: (value: number) => void;
  showPresetControls?: boolean;
  presets: LogFilterPreset[];
  activePresetId: string;
  onApplyPreset: (presetId: string) => void;
  onSavePreset: () => void;
  onDeletePreset: () => void;
}

/**
 * Right-side Sheet containing all advanced log filter controls.
 * Replaces the legacy inline collapsible advanced row from log-toolbar.
 */
export function LogAdvancedFilterSheet({
  open,
  onOpenChange,
  filter,
  onFilterChange,
  onTimeRangeChange,
  showBookmarksOnly,
  onShowBookmarksOnlyChange,
  showBookmarksToggle = true,
  showQueryScanLimit = false,
  showMaxLogs = true,
  maxLogs,
  onMaxLogsChange,
  showPresetControls = true,
  presets,
  activePresetId,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
}: LogAdvancedFilterSheetProps) {
  const { t } = useLocale();

  const initialPreset: TimeRangePreset =
    filter.startTime || filter.endTime ? "custom" : "all";

  const [presetOverride, setPresetOverride] = useState<TimeRangePreset | null>(
    null,
  );

  // Reset override whenever the underlying filter range goes back to "all"
  // — derived during render, not via an effect.
  const isUnbounded = !filter.startTime && !filter.endTime;
  if (isUnbounded && presetOverride === "custom") {
    setPresetOverride(null);
  }

  const timeRangePreset: TimeRangePreset = presetOverride ?? initialPreset;

  // customStart / customEnd are derived directly from filter so external
  // updates (e.g. preset application) automatically refresh the inputs.
  const customStart = formatDateTimeInput(filter.startTime);
  const customEnd = formatDateTimeInput(filter.endTime);

  const timeRangeOptions = useMemo(
    () => ({
      all: t("logs.timeRangeAll"),
      "1h": t("logs.timeRangeLastHour"),
      "24h": t("logs.timeRangeLast24Hours"),
      "7d": t("logs.timeRangeLast7Days"),
      custom: t("logs.timeRangeCustom"),
    }),
    [t],
  );

  const handlePresetChange = useCallback(
    (value: string) => {
      const preset = value as TimeRangePreset;
      setPresetOverride(preset);
      const now = Date.now();
      if (preset === "all") {
        onTimeRangeChange(null, null);
        return;
      }
      if (preset === "1h") {
        onTimeRangeChange(now - 60 * 60 * 1000, now);
        return;
      }
      if (preset === "24h") {
        onTimeRangeChange(now - 24 * 60 * 60 * 1000, now);
        return;
      }
      if (preset === "7d") {
        onTimeRangeChange(now - 7 * 24 * 60 * 60 * 1000, now);
        return;
      }
      // For "custom" preset: keep existing range, user will edit inputs.
    },
    [onTimeRangeChange],
  );

  const handleCustomStartChange = useCallback(
    (value: string) => {
      onTimeRangeChange(
        parseDateTimeInput(value),
        parseDateTimeInput(customEnd),
      );
    },
    [customEnd, onTimeRangeChange],
  );

  const handleCustomEndChange = useCallback(
    (value: string) => {
      onTimeRangeChange(
        parseDateTimeInput(customStart),
        parseDateTimeInput(value),
      );
    },
    [customStart, onTimeRangeChange],
  );

  const handleMaxScanLinesChange = useCallback(
    (value: string) => {
      if (!value.trim()) {
        onFilterChange({ maxScanLines: null });
        return;
      }
      const parsed = Number.parseInt(value, 10);
      if (!Number.isNaN(parsed)) {
        const clamped = Math.min(
          MAX_SCAN_LINES,
          Math.max(MIN_SCAN_LINES, parsed),
        );
        onFilterChange({ maxScanLines: clamped });
      }
    },
    [onFilterChange],
  );

  const handleMaxLogsChange = useCallback(
    (value: string) => {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isNaN(parsed)) {
        onMaxLogsChange(Math.max(100, parsed));
      }
    },
    [onMaxLogsChange],
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        data-testid="log-advanced-filter-sheet"
      >
        <SheetHeader className="border-b">
          <SheetTitle>{t("logs.advancedFilters")}</SheetTitle>
          <SheetDescription>
            {t("logs.advancedFiltersDescription")}
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-6 p-4">
            {/* Time range */}
            <section className="space-y-3" data-section="time-range">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("logs.timeRange")}
              </h3>
              <Select
                value={timeRangePreset}
                onValueChange={handlePresetChange}
              >
                <SelectTrigger className="h-9" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{timeRangeOptions.all}</SelectItem>
                  <SelectItem value="1h">{timeRangeOptions["1h"]}</SelectItem>
                  <SelectItem value="24h">{timeRangeOptions["24h"]}</SelectItem>
                  <SelectItem value="7d">{timeRangeOptions["7d"]}</SelectItem>
                  <SelectItem value="custom">
                    {timeRangeOptions.custom}
                  </SelectItem>
                </SelectContent>
              </Select>
              {timeRangePreset === "custom" ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label
                      htmlFor="advanced-time-start"
                      className="text-xs text-muted-foreground"
                    >
                      {t("logs.timeRangeStart")}
                    </Label>
                    <Input
                      id="advanced-time-start"
                      type="datetime-local"
                      value={customStart}
                      onChange={(event) =>
                        handleCustomStartChange(event.target.value)
                      }
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="advanced-time-end"
                      className="text-xs text-muted-foreground"
                    >
                      {t("logs.timeRangeEnd")}
                    </Label>
                    <Input
                      id="advanced-time-end"
                      type="datetime-local"
                      value={customEnd}
                      onChange={(event) =>
                        handleCustomEndChange(event.target.value)
                      }
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
              ) : null}
            </section>

            <Separator />

            {/* Target filter */}
            <section className="space-y-3" data-section="target">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("logs.targetFilter")}
              </h3>
              <Select
                value={filter.target ?? "all"}
                onValueChange={(v) =>
                  onFilterChange({ target: v === "all" ? undefined : v })
                }
              >
                <SelectTrigger className="h-9" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("logs.allTargets")}</SelectItem>
                  {KNOWN_TARGETS.map((target) => (
                    <SelectItem key={target} value={target}>
                      {target}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </section>

            <Separator />

            {/* Toggles: regex + bookmarks */}
            <section className="space-y-3" data-section="toggles">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("logs.matching")}
              </h3>
              <div className="flex items-center justify-between gap-3">
                <Label
                  htmlFor="advanced-regex"
                  className="text-sm font-medium"
                >
                  {t("logs.regex")}
                </Label>
                <Switch
                  id="advanced-regex"
                  checked={Boolean(filter.useRegex)}
                  onCheckedChange={(checked) =>
                    onFilterChange({ useRegex: checked })
                  }
                />
              </div>
              {showBookmarksToggle ? (
                <div className="flex items-center justify-between gap-3">
                  <Label
                    htmlFor="advanced-bookmarks"
                    className="text-sm font-medium"
                  >
                    {t("logs.bookmarksOnly")}
                  </Label>
                  <Switch
                    id="advanced-bookmarks"
                    checked={showBookmarksOnly}
                    onCheckedChange={onShowBookmarksOnlyChange}
                  />
                </div>
              ) : null}
            </section>

            {/* Max scan lines (file viewer) */}
            {showQueryScanLimit ? (
              <>
                <Separator />
                <section className="space-y-3" data-section="scan-limit">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("logs.maxScanLines")}
                  </h3>
                  <Input
                    type="number"
                    min={MIN_SCAN_LINES}
                    max={MAX_SCAN_LINES}
                    step={1_000}
                    value={filter.maxScanLines ?? ""}
                    placeholder="20000"
                    onChange={(event) =>
                      handleMaxScanLinesChange(event.target.value)
                    }
                    className="h-9"
                    aria-label={t("logs.maxScanLines")}
                  />
                  <div className="flex flex-wrap gap-2">
                    {SCAN_LINE_PRESETS.map((preset) => (
                      <Button
                        key={preset}
                        type="button"
                        size="sm"
                        variant={
                          filter.maxScanLines === preset
                            ? "secondary"
                            : "outline"
                        }
                        className="h-8 px-2.5 text-xs"
                        onClick={() =>
                          onFilterChange({ maxScanLines: preset })
                        }
                      >
                        {preset / 1000}k
                      </Button>
                    ))}
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        filter.maxScanLines == null ? "secondary" : "outline"
                      }
                      className="h-8 px-2.5 text-xs"
                      onClick={() => onFilterChange({ maxScanLines: null })}
                    >
                      {t("logs.scanAll")}
                    </Button>
                  </div>
                </section>
              </>
            ) : null}

            {/* Max logs (realtime) */}
            {showMaxLogs ? (
              <>
                <Separator />
                <section className="space-y-3" data-section="max-logs">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("logs.maxLogs")}
                  </h3>
                  <Input
                    type="number"
                    min={100}
                    step={100}
                    value={maxLogs}
                    onChange={(event) =>
                      handleMaxLogsChange(event.target.value)
                    }
                    className="h-9"
                    aria-label={t("logs.maxLogs")}
                  />
                </section>
              </>
            ) : null}

            {/* Saved views / presets */}
            {showPresetControls ? (
              <>
                <Separator />
                <section className="space-y-3" data-section="presets">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("logs.presets")}
                  </h3>
                  <Select
                    value={activePresetId}
                    onValueChange={onApplyPreset}
                  >
                    <SelectTrigger className="h-9" size="sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">
                        {t("logs.presetNone")}
                      </SelectItem>
                      {presets.map((preset) => (
                        <SelectItem key={preset.id} value={preset.id}>
                          {preset.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 flex-1"
                      onClick={onSavePreset}
                    >
                      {t("logs.savePreset")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className={cn(
                        "h-8 flex-1",
                        activePresetId === "none" && "opacity-50",
                      )}
                      onClick={onDeletePreset}
                      disabled={activePresetId === "none"}
                    >
                      {t("logs.deletePreset")}
                    </Button>
                  </div>
                </section>
              </>
            ) : null}
          </div>
        </ScrollArea>

        <SheetFooter className="border-t p-3">
          <SheetClose asChild>
            <Button variant="secondary" size="sm" className="w-full">
              {t("common.close")}
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
