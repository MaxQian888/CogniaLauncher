"use client";

import { FilePlus2, FileText } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { PinDiff } from "@/lib/tauri";
import { cn } from "@/lib/utils";

interface PinWriteDiffDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  diff: PinDiff | null;
  /** When provided, shows a confirm button that applies the write. */
  onConfirm?: () => void;
  confirming?: boolean;
  t: (key: string, params?: Record<string, string | number>) => string;
}

/** Single side (before/after) of the full-content comparison. */
function ContentPane({
  label,
  content,
  highlight,
}: {
  label: string;
  content: string;
  highlight?: boolean;
}) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <ScrollArea
        className={cn(
          "h-48 rounded-md border",
          highlight && "border-primary/40",
        )}
      >
        <pre className="p-2 text-xs font-mono whitespace-pre-wrap break-all">
          {content || " "}
        </pre>
      </ScrollArea>
    </div>
  );
}

/**
 * Preview of a pin write-back: field-level old -> new summary plus the full
 * before/after file content. Optionally confirms the write.
 */
export function PinWriteDiffDialog({
  open,
  onOpenChange,
  diff,
  onConfirm,
  confirming,
  t,
}: PinWriteDiffDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {diff?.created ? (
              <FilePlus2 className="h-4 w-4" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            {t("environments.pin.diffTitle")}
          </DialogTitle>
          <DialogDescription className="font-mono text-xs break-all">
            {diff?.path}
          </DialogDescription>
        </DialogHeader>

        {diff && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {diff.field && (
                <Badge variant="outline" className="font-mono text-[10px]">
                  {diff.field}
                </Badge>
              )}
              <span className="font-mono text-xs text-muted-foreground line-through">
                {diff.oldValue ?? t("environments.pin.diffNoPrevious")}
              </span>
              <span className="text-muted-foreground">→</span>
              <span className="font-mono text-xs font-medium">
                {diff.newValue}
              </span>
              {diff.created && (
                <Badge variant="secondary" className="text-[10px]">
                  {t("environments.pin.diffCreated")}
                </Badge>
              )}
              {diff.unchanged && (
                <Badge variant="secondary" className="text-[10px]">
                  {t("environments.pin.diffNoChanges")}
                </Badge>
              )}
            </div>

            {!diff.unchanged && (
              <div className="flex gap-3">
                {!diff.created && (
                  <ContentPane
                    label={t("environments.pin.diffBefore")}
                    content={diff.oldContent}
                  />
                )}
                <ContentPane
                  label={t("environments.pin.diffAfter")}
                  content={diff.newContent}
                  highlight
                />
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
          {onConfirm && diff && !diff.unchanged && (
            <Button onClick={onConfirm} disabled={confirming}>
              {t("environments.pin.applyWrite")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
