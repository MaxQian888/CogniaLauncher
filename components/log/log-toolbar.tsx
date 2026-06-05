"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ToolbarRow } from "@/components/ui/toolbar";
import { LogLevelToggleBar } from "./toolbar/log-level-toggle-bar";
import { LogAdvancedFilterSheet } from "./toolbar/log-advanced-filter-sheet";
import { LogExportMenu } from "./toolbar/log-export-menu";
import { LogRealtimeControls } from "./toolbar/log-realtime-controls";
import { useLogStore } from "@/lib/stores/log";
import { useLogs } from "@/hooks/logs/use-logs";
import { useLocale } from "@/components/providers/locale-provider";
import { Filter, Search, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LogFilter, LogLevel, LogPresetScope } from "@/types/log";

interface LogToolbarProps {
  onExport?: (format: "txt" | "json" | "csv") => void;
  onDiagnosticExport?: () => void;
  showRealtimeControls?: boolean;
  showMaxLogs?: boolean;
  showQueryScanLimit?: boolean;
  showPresetControls?: boolean;
  presetScope?: LogPresetScope;
  filterState?: LogFilter;
  onSearchChange?: (search: string) => void;
  onToggleLevel?: (level: LogLevel) => void;
  onFilterChange?: (filter: Partial<LogFilter>) => void;
  onTimeRangeChange?: (
    startTime: number | null,
    endTime: number | null,
  ) => void;
  showBookmarksOnly?: boolean;
  onShowBookmarksOnlyChange?: (show: boolean) => void;
  showBookmarksToggle?: boolean;
}

export function LogToolbar({
  onExport,
  onDiagnosticExport,
  showRealtimeControls = true,
  showMaxLogs = true,
  showQueryScanLimit = false,
  showPresetControls = true,
  presetScope = "realtime",
  filterState,
  onSearchChange,
  onToggleLevel,
  onFilterChange,
  onTimeRangeChange,
  showBookmarksOnly,
  onShowBookmarksOnlyChange,
  showBookmarksToggle = true,
}: LogToolbarProps) {
  const { t } = useLocale();
  const {
    filter: storeFilter,
    autoScroll,
    paused,
    maxLogs,
    setSearch: setStoreSearch,
    toggleLevel: toggleStoreLevel,
    setFilter: setStoreFilter,
    setTimeRange: setStoreTimeRange,
    toggleAutoScroll,
    togglePaused,
    clearLogs,
    setMaxLogs,
    getLogStats,
    showBookmarksOnly: storeShowBookmarksOnly,
    setShowBookmarksOnly: setStoreShowBookmarksOnly,
    saveFilterPreset,
    deleteFilterPreset,
    getFilterPresets,
  } = useLogStore();
  const { exportLogs } = useLogs();

  const filter = filterState ?? storeFilter;
  const setSearch = onSearchChange ?? setStoreSearch;
  const toggleLevel = onToggleLevel ?? toggleStoreLevel;
  const setFilter = onFilterChange ?? setStoreFilter;
  const setTimeRange = onTimeRangeChange ?? setStoreTimeRange;
  const activeShowBookmarksOnly = showBookmarksOnly ?? storeShowBookmarksOnly;
  const setShowBookmarksOnly =
    onShowBookmarksOnlyChange ?? setStoreShowBookmarksOnly;

  const stats = getLogStats();
  const scopedPresets = getFilterPresets(presetScope);

  const [localSearch, setLocalSearch] = useState<string | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string>("none");
  const searchValue = localSearch ?? filter.search;

  const handleSearchChange = useCallback(
    (value: string) => {
      setLocalSearch(value);
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
      searchDebounceRef.current = setTimeout(() => {
        setSearch(value);
        setLocalSearch((current) => (current === value ? null : current));
      }, 300);
    },
    [setSearch],
  );

  useEffect(
    () => () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    },
    [],
  );

  const activeFiltersCount = useMemo(
    () =>
      (filter.startTime || filter.endTime ? 1 : 0) +
      (filter.useRegex ? 1 : 0) +
      (filter.target ? 1 : 0) +
      (filter.maxScanLines ? 1 : 0) +
      (showBookmarksToggle && activeShowBookmarksOnly ? 1 : 0),
    [
      activeShowBookmarksOnly,
      filter.endTime,
      filter.maxScanLines,
      filter.startTime,
      filter.target,
      filter.useRegex,
      showBookmarksToggle,
    ],
  );

  const handleExport = useCallback(
    (format: "txt" | "json" | "csv") => {
      if (onExport) {
        onExport(format);
        return;
      }
      exportLogs(format);
    },
    [exportLogs, onExport],
  );

  const handleDiagnosticExport = useCallback(() => {
    if (onDiagnosticExport) {
      onDiagnosticExport();
      return;
    }
    handleExport("json");
  }, [handleExport, onDiagnosticExport]);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      if (presetId === "none") {
        setActivePresetId("none");
        return;
      }
      const preset = scopedPresets.find((item) => item.id === presetId);
      if (!preset) {
        setActivePresetId("none");
        return;
      }
      setLocalSearch(null);
      setSearch(preset.filter.search ?? "");
      setFilter({
        levels: [...preset.filter.levels],
        target: preset.filter.target,
        useRegex: preset.filter.useRegex ?? false,
        maxScanLines: preset.filter.maxScanLines ?? null,
      });
      setTimeRange(
        preset.filter.startTime ?? null,
        preset.filter.endTime ?? null,
      );
      setActivePresetId(presetId);
    },
    [scopedPresets, setFilter, setSearch, setTimeRange],
  );

  const handleSavePreset = useCallback(() => {
    const name = window.prompt(
      t("logs.presetNamePrompt"),
      t("logs.presetDefaultName"),
    );
    if (!name) return;
    const id = saveFilterPreset(name, presetScope, {
      levels: [...filter.levels],
      search: searchValue,
      target: filter.target,
      useRegex: filter.useRegex ?? false,
      maxScanLines: filter.maxScanLines ?? null,
      startTime: filter.startTime ?? null,
      endTime: filter.endTime ?? null,
    });
    setActivePresetId(id);
  }, [filter, presetScope, saveFilterPreset, searchValue, t]);

  const handleDeletePreset = useCallback(() => {
    if (activePresetId === "none") return;
    deleteFilterPreset(activePresetId);
    setActivePresetId("none");
  }, [activePresetId, deleteFilterPreset]);

  return (
    <section
      className="flex flex-col gap-2 border-b bg-background/95 p-2 backdrop-blur supports-backdrop-filter:bg-background/60 sm:gap-3 sm:p-3"
      aria-label={t("logs.filter")}
      data-testid="log-toolbar-shell"
    >
      <ToolbarRow
        role="group"
        aria-label="Primary log controls"
        data-testid="log-toolbar-primary-row"
        className="gap-2"
      >
        {/* Search */}
        <div
          className="relative min-w-0 flex-1 basis-full sm:basis-auto"
          role="search"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder={t("logs.searchPlaceholder")}
            value={searchValue}
            onChange={(event) => handleSearchChange(event.target.value)}
            className="h-8 pl-9 pr-8 text-sm"
            aria-label={t("logs.searchPlaceholder")}
            data-testid="log-toolbar-search"
          />
          {searchValue && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2"
              onClick={() => {
                if (searchDebounceRef.current) {
                  clearTimeout(searchDebounceRef.current);
                }
                setLocalSearch(null);
                setSearch("");
              }}
              aria-label={t("logs.clearSearch")}
            >
              <X className="h-3.5 w-3.5 text-muted-foreground" />
            </Button>
          )}
        </div>

        {/* Level toggle chips */}
        <LogLevelToggleBar
          value={filter.levels}
          counts={stats.byLevel}
          onToggle={toggleLevel}
          className="shrink-0"
        />

        {/* Advanced filter sheet trigger */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={
                advancedOpen || activeFiltersCount > 0 ? "secondary" : "outline"
              }
              size="sm"
              className="h-8 shrink-0 gap-1.5 px-2"
              onClick={() => setAdvancedOpen(true)}
              aria-label={t("logs.advancedFilters")}
              aria-haspopup="dialog"
              data-testid="log-toolbar-advanced-trigger"
            >
              <Filter className="h-4 w-4" />
              <span className="hidden sm:inline">{t("logs.advanced")}</span>
              {activeFiltersCount > 0 ? (
                <Badge className="ml-0.5 h-5 min-w-5 px-1 text-[10px]">
                  {activeFiltersCount}
                </Badge>
              ) : null}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {activeFiltersCount > 0
              ? t("logs.advancedFilters.count", { count: activeFiltersCount })
              : t("logs.advancedFilters")}
          </TooltipContent>
        </Tooltip>

        {/* Realtime controls */}
        {showRealtimeControls ? (
          <LogRealtimeControls
            paused={paused}
            onTogglePaused={togglePaused}
            autoScroll={autoScroll}
            onToggleAutoScroll={toggleAutoScroll}
            className="shrink-0"
          />
        ) : null}

        {/* Export menu */}
        <LogExportMenu
          onExport={handleExport}
          onDiagnosticExport={handleDiagnosticExport}
          className={cn("shrink-0", showRealtimeControls && "ml-auto sm:ml-0")}
        />

        {/* Clear */}
        {showRealtimeControls ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={clearLogs}
                aria-label={t("logs.clear")}
                data-testid="log-toolbar-clear"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("logs.clear")}</TooltipContent>
          </Tooltip>
        ) : null}
      </ToolbarRow>

      <LogAdvancedFilterSheet
        open={advancedOpen}
        onOpenChange={setAdvancedOpen}
        filter={filter}
        onFilterChange={setFilter}
        onTimeRangeChange={setTimeRange}
        showBookmarksOnly={activeShowBookmarksOnly}
        onShowBookmarksOnlyChange={setShowBookmarksOnly}
        showBookmarksToggle={showBookmarksToggle}
        showQueryScanLimit={showQueryScanLimit}
        showMaxLogs={showRealtimeControls && showMaxLogs}
        maxLogs={maxLogs}
        onMaxLogsChange={setMaxLogs}
        showPresetControls={showPresetControls}
        presets={scopedPresets}
        activePresetId={activePresetId}
        onApplyPreset={handleApplyPreset}
        onSavePreset={handleSavePreset}
        onDeletePreset={handleDeletePreset}
      />
    </section>
  );
}
