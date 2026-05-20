"use client";

import { Link2, Unlink2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";
import type { WidgetRange } from "@/lib/stores/dashboard";

interface SharedRangeIndicatorProps {
  useShared: boolean;
  globalRange: WidgetRange;
  localRange: WidgetRange;
  onToggle: () => void;
  className?: string;
  disabled?: boolean;
}

export function SharedRangeIndicator({
  useShared,
  globalRange,
  localRange,
  onToggle,
  className,
  disabled,
}: SharedRangeIndicatorProps) {
  const { t } = useLocale();
  const Icon = useShared ? Link2 : Unlink2;
  const tooltipText = useShared
    ? t("dashboard.sharedRange.following", { range: globalRange })
    : t("dashboard.sharedRange.independent", { range: localRange });

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggle}
          disabled={disabled}
          aria-pressed={useShared}
          aria-label={tooltipText}
          className={cn(
            "h-6 w-6 shrink-0",
            useShared ? "text-primary" : "text-muted-foreground",
            className,
          )}
          data-testid="dashboard-shared-range-indicator"
        >
          <Icon className="h-3.5 w-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">{tooltipText}</TooltipContent>
    </Tooltip>
  );
}
