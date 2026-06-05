"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  SettingsSearchResult,
  UseSettingsSearchReturn,
} from "@/hooks/settings/use-settings-search";
import {
  SETTINGS_SECTIONS,
  type SettingsSection,
} from "@/lib/constants/settings-registry";
import type { TranslateFunction } from "@/types/settings";
import { isInputFocused } from "@/lib/utils/dom";

interface SettingsSearchProps {
  search: UseSettingsSearchReturn;
  onNavigateToSetting?: (
    section: SettingsSection,
    key: string,
    focusId?: string,
  ) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  t: TranslateFunction;
  className?: string;
}

/**
 * Phase 6: the legacy inline dropdown was capped at 8 results and competed with
 * the section list for vertical space. This version keeps the visible search
 * input as a discoverable affordance and opens a CommandDialog overlay (cmdk)
 * for the actual results — uncapped, grouped by section, with full keyboard
 * navigation provided by cmdk itself.
 *
 * Reuses primitives from components/ui/command.tsx to stay consistent with the
 * global command palette (Ctrl+K) without coupling the two.
 */
export function SettingsSearch({
  search,
  onNavigateToSetting,
  inputRef,
  t,
  className,
}: SettingsSearchProps) {
  const internalInputRef = useRef<HTMLInputElement>(null);
  const resolvedInputRef = inputRef ?? internalInputRef;
  // `explicitlyOpened` covers the case where the user pressed '/' or clicked
  // the input without typing yet. The dialog is derived as
  // `isSearching || explicitlyOpened` so we never need a useEffect to keep
  // dialog state in sync with search state.
  const [explicitlyOpened, setExplicitlyOpened] = useState(false);
  const {
    query,
    setQuery,
    results,
    isSearching,
    clearSearch,
    totalResults,
  } = search;
  const dialogOpen = isSearching || explicitlyOpened;

  // Group results by section once per render; preserves SETTINGS_SECTIONS order
  // so results group headers always read in the same order as the sidebar.
  const groupedResults = useMemo(() => {
    const bySection = new Map<SettingsSection, SettingsSearchResult[]>();
    for (const result of results) {
      const sectionId = result.setting.section;
      const bucket = bySection.get(sectionId);
      if (bucket) {
        bucket.push(result);
      } else {
        bySection.set(sectionId, [result]);
      }
    }
    return SETTINGS_SECTIONS.filter((section) => bySection.has(section.id)).map(
      (section) => ({
        section,
        items: bySection.get(section.id) ?? [],
      }),
    );
  }, [results]);

  // Open the dialog when '/' is pressed outside of an input.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "/" && !isInputFocused() && !dialogOpen) {
        e.preventDefault();
        setExplicitlyOpened(true);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [dialogOpen]);

  const handleResultClick = (result: SettingsSearchResult) => {
    if (onNavigateToSetting) {
      onNavigateToSetting(
        result.setting.section,
        result.setting.key,
        result.setting.focusId,
      );
    }
    setExplicitlyOpened(false);
    clearSearch();
  };

  const handleDialogOpenChange = (open: boolean) => {
    setExplicitlyOpened(open);
    if (!open) {
      // Closing the dialog also clears the query so the next open starts fresh.
      clearSearch();
    }
  };

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={resolvedInputRef}
          type="text"
          placeholder={t("settings.search.placeholder")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.length > 0) {
              setExplicitlyOpened(true);
            }
          }}
          onFocus={() => {
            if (query.length > 0) setExplicitlyOpened(true);
          }}
          onClick={() => setExplicitlyOpened(true)}
          className="pl-10 pr-20"
          aria-label={t("settings.search.label")}
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
          {isSearching && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={(e) => {
                e.stopPropagation();
                clearSearch();
                setExplicitlyOpened(false);
              }}
              aria-label={t("settings.search.clear")}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
          <Kbd className="hidden sm:inline-flex">/</Kbd>
        </div>
      </div>

      <CommandDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
      >
        <CommandInput
          placeholder={t("settings.search.placeholder")}
          value={query}
          onValueChange={setQuery}
        />
        <CommandList aria-label={t("settings.search.results")}>
          {!isSearching || totalResults === 0 ? (
            <CommandEmpty>{t("settings.search.noResults")}</CommandEmpty>
          ) : (
            groupedResults.map(({ section, items }) => (
              <CommandGroup
                key={section.id}
                heading={t(section.labelKey)}
              >
                {items.map((result) => (
                  <CommandItem
                    key={result.setting.key}
                    value={`${result.setting.key} ${result.setting.labelKey} ${(result.setting.keywords ?? []).join(" ")}`}
                    onSelect={() => handleResultClick(result)}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">
                            {t(result.setting.labelKey)}
                          </span>
                          {result.setting.advanced && (
                            <Badge variant="outline" className="text-xs">
                              {t("settings.search.advanced")}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {t(result.setting.descKey)}
                        </p>
                      </div>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))
          )}
        </CommandList>
      </CommandDialog>
    </div>
  );
}
