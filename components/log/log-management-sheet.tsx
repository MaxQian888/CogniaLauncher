"use client";

import { ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";

interface LogManagementSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  className?: string;
}

/**
 * Sheet wrapper that hosts the contextual rail content (diagnostics + management cards)
 * for compact viewports (md-lg) and mobile fallback.
 *
 * The children passed in should be the rendered contextual sections; the Sheet
 * handles layout, scrolling, and accessibility.
 */
export function LogManagementSheet({
  open,
  onOpenChange,
  children,
  className,
}: LogManagementSheetProps) {
  const { t } = useLocale();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          "flex w-full flex-col gap-0 p-0 sm:max-w-md",
          className,
        )}
        data-testid="logs-management-sheet"
      >
        <SheetHeader className="border-b">
          <SheetTitle>{t("logs.rail.manage")}</SheetTitle>
          <SheetDescription>
            {t("logs.rail.manageDescription")}
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-4 p-4">{children}</div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
