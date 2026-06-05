"use client";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLocale } from "@/components/providers/locale-provider";
import { Settings2, PanelRightOpen } from "lucide-react";
import { cn } from "@/lib/utils";

interface LogRailCollapsedProps {
  /** Open the management sheet */
  onOpenManagement: () => void;
  /** Optional: count of attention items that should highlight the button */
  attentionCount?: number;
  className?: string;
}

/**
 * Narrow icon column shown on md-lg viewports as a compact stand-in for the
 * full contextual rail. Clicking the buttons opens the management sheet.
 */
export function LogRailCollapsed({
  onOpenManagement,
  attentionCount = 0,
  className,
}: LogRailCollapsedProps) {
  const { t } = useLocale();

  return (
    <TooltipProvider delayDuration={200}>
      <aside
        data-testid="logs-contextual-rail-collapsed"
        className={cn(
          "flex h-full w-14 shrink-0 flex-col items-center gap-2 rounded-lg border bg-card py-2",
          className,
        )}
        aria-label={t("logs.rail.collapsed")}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenManagement}
              className="relative h-10 w-10"
              aria-label={t("logs.rail.expand")}
              data-testid="logs-rail-expand"
            >
              <PanelRightOpen className="h-4 w-4" />
              {attentionCount > 0 ? (
                <span
                  className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-500 px-0.5 text-[9px] font-semibold text-white"
                  aria-hidden
                >
                  {attentionCount}
                </span>
              ) : null}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">{t("logs.rail.expand")}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenManagement}
              className="h-10 w-10"
              aria-label={t("logs.rail.manage")}
              data-testid="logs-rail-manage"
            >
              <Settings2 className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">{t("logs.rail.manage")}</TooltipContent>
        </Tooltip>
      </aside>
    </TooltipProvider>
  );
}
