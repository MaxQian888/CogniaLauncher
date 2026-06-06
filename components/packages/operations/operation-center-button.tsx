"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLocale } from "@/components/providers/locale-provider";
import { useOperationQueue } from "@/hooks/packages/use-operation-queue";
import { ListChecks } from "lucide-react";

/** Header trigger for the operation center; badge = running + queued. */
export function OperationCenterButton() {
  const { t } = useLocale();
  const { badgeCount, setPanelOpen } = useOperationQueue();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-7"
          onClick={() => setPanelOpen(true)}
          aria-label={t("packages.operationCenter")}
          data-testid="operation-center-button"
        >
          <ListChecks className="h-4 w-4" />
          {badgeCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -right-1 -top-1 h-4 min-w-4 rounded-full px-1 text-[10px] leading-none"
              data-testid="operation-center-badge"
            >
              {badgeCount > 99 ? "99+" : badgeCount}
            </Badge>
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t("packages.operationCenter")}</TooltipContent>
    </Tooltip>
  );
}
