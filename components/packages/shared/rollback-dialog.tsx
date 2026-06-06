"use client";

import { useCallback, useEffect, useState } from "react";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { useLocale } from "@/components/providers/locale-provider";
import { GitBranch, Loader2 } from "lucide-react";
import * as tauri from "@/lib/tauri";
import type { RollbackDialogProps } from "@/types/packages";

/**
 * Rollback target picker: loads the package's version list and rolls back to
 * the selected (non-current) release.
 */
export function RollbackDialog({
  open,
  onOpenChange,
  packageName,
  provider,
  currentVersion,
  onRollback,
}: RollbackDialogProps) {
  const { t } = useLocale();
  const [versions, setVersions] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await tauri.packageVersions(packageName, provider);
      setVersions(result.map((v) => v.version));
    } catch (error) {
      console.error("Failed to load versions for rollback:", error);
      setVersions([]);
    } finally {
      setLoading(false);
    }
  }, [packageName, provider]);

  useEffect(() => {
    if (open) {
      setSelected("");
      void load();
    }
  }, [open, load]);

  const handleRollback = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await onRollback(packageName, selected, provider);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  const candidates = versions.filter((version) => version !== currentVersion);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="rollback-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitBranch className="h-4 w-4" />
            {t("packages.rollbackTitle", { name: packageName })}
          </DialogTitle>
          <DialogDescription>
            {t("packages.rollbackSelectVersion")}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : candidates.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("packages.rollbackNoVersions")}
          </p>
        ) : (
          <ScrollArea className="max-h-[40dvh] rounded-md border p-2">
            <RadioGroup value={selected} onValueChange={setSelected}>
              {candidates.map((version) => (
                <Label
                  key={version}
                  htmlFor={`rollback-${version}`}
                  className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-accent"
                >
                  <RadioGroupItem value={version} id={`rollback-${version}`} />
                  <span className="font-mono text-sm">{version}</span>
                  {version === currentVersion && (
                    <Badge variant="secondary" className="text-xs">
                      {t("packages.detail.currentVersion")}
                    </Badge>
                  )}
                </Label>
              ))}
            </RadioGroup>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleRollback}
            disabled={!selected || submitting}
            data-testid="rollback-confirm"
          >
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("packages.rollback")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
