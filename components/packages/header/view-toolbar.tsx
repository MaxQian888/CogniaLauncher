"use client";

import { LayoutGrid, Table as TableIcon, Rows3, Square, Maximize2, Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import { usePackageStore } from "@/lib/stores/packages";

export interface ViewToolbarProps {
  className?: string;
  onOpenKeyboardHelp?: () => void;
}

export function ViewToolbar({ className, onOpenKeyboardHelp }: ViewToolbarProps) {
  const { t } = useLocale();
  const viewMode = usePackageStore((s) => s.viewMode);
  const density = usePackageStore((s) => s.density);
  const setViewMode = usePackageStore((s) => s.setViewMode);
  const setDensity = usePackageStore((s) => s.setDensity);

  return (
    <TooltipProvider delayDuration={200}>
      <div
        className={cn("flex items-center gap-2", className)}
        data-testid="packages-view-toolbar"
      >
        <ToggleGroup
          type="single"
          value={viewMode}
          onValueChange={(v) => {
            if (v === "card" || v === "table") setViewMode(v);
          }}
          aria-label={t("packages.viewToggle.label")}
          size="sm"
          data-testid="packages-view-toggle"
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <ToggleGroupItem value="card" aria-label={t("packages.viewToggle.card")}>
                <LayoutGrid className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent>{t("packages.viewToggle.card")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <ToggleGroupItem value="table" aria-label={t("packages.viewToggle.table")}>
                <TableIcon className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent>{t("packages.viewToggle.table")}</TooltipContent>
          </Tooltip>
        </ToggleGroup>

        <span className="h-5 w-px bg-border" aria-hidden />

        <ToggleGroup
          type="single"
          value={density}
          onValueChange={(v) => {
            if (v === "compact" || v === "comfortable" || v === "detailed") setDensity(v);
          }}
          aria-label={t("packages.densityToggle.label")}
          size="sm"
          data-testid="packages-density-toggle"
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <ToggleGroupItem value="compact" aria-label={t("packages.densityToggle.compact")}>
                <Rows3 className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent>{t("packages.densityToggle.compact")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <ToggleGroupItem value="comfortable" aria-label={t("packages.densityToggle.comfortable")}>
                <Square className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent>{t("packages.densityToggle.comfortable")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <ToggleGroupItem value="detailed" aria-label={t("packages.densityToggle.detailed")}>
                <Maximize2 className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent>{t("packages.densityToggle.detailed")}</TooltipContent>
          </Tooltip>
        </ToggleGroup>

        {onOpenKeyboardHelp ? (
          <>
            <span className="h-5 w-px bg-border" aria-hidden />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onOpenKeyboardHelp}
                  aria-label={t("packages.shortcuts.openHelp")}
                  data-testid="packages-shortcut-help-trigger"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("packages.shortcuts.openHelp")}</TooltipContent>
            </Tooltip>
          </>
        ) : null}
      </div>
    </TooltipProvider>
  );
}
