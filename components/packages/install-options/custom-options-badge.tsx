"use client";

import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLocale } from "@/components/providers/locale-provider";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

/** Small badge indicating a package has persisted custom install options. */
export function CustomOptionsBadge({ className }: { className?: string }) {
  const { t } = useLocale();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          className={cn("gap-1 text-muted-foreground", className)}
          data-testid="custom-options-badge"
        >
          <SlidersHorizontal className="h-3 w-3" />
          {t("packages.customOptionsBadge")}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>{t("packages.customOptionsTooltip")}</TooltipContent>
    </Tooltip>
  );
}
