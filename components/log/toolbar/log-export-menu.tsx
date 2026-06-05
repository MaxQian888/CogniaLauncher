"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocale } from "@/components/providers/locale-provider";
import { Download } from "lucide-react";
import { cn } from "@/lib/utils";

interface LogExportMenuProps {
  onExport: (format: "txt" | "json" | "csv") => void;
  onDiagnosticExport: () => void;
  className?: string;
  /** Render compactly (icon-only button) */
  iconOnly?: boolean;
}

export function LogExportMenu({
  onExport,
  onDiagnosticExport,
  className,
  iconOnly = true,
}: LogExportMenuProps) {
  const { t } = useLocale();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={iconOnly ? "icon" : "sm"}
          className={cn(
            iconOnly ? "h-8 w-8" : "h-8 gap-1.5",
            "shrink-0",
            className,
          )}
          aria-label={t("logs.export")}
          data-testid="log-export-menu-trigger"
        >
          <Download className={cn("h-4 w-4", !iconOnly && "mr-1")} />
          {!iconOnly ? (
            <span className="text-xs">{t("logs.export")}</span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          {t("logs.export")}
        </DropdownMenuLabel>
        <DropdownMenuItem onClick={() => onExport("txt")}>
          {t("logs.exportTxt")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onExport("json")}>
          {t("logs.exportJson")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onExport("csv")}>
          {t("logs.exportCsv")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onDiagnosticExport}>
          {t("logs.exportDiagnostic")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
