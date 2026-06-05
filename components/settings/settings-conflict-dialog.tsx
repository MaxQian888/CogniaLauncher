"use client";

import { Check, Undo2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type {
  ConfigConflictEntry,
  ConflictResolution,
  TranslateFunction,
} from "@/types/settings";

export interface SettingsConflictDialogProps {
  open: boolean;
  conflicts: ConfigConflictEntry[];
  onResolveOne: (key: string, resolution: ConflictResolution) => void;
  onResolveAll: (resolution: ConflictResolution) => void;
  onClose: () => void;
  t: TranslateFunction;
}

function ConflictValue({
  label,
  value,
  highlight,
  t,
}: {
  label: string;
  value: string;
  highlight: "mine" | "theirs";
  t: TranslateFunction;
}) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={
          highlight === "mine"
            ? "truncate font-mono text-xs text-amber-600 dark:text-amber-400"
            : "truncate font-mono text-xs text-sky-600 dark:text-sky-400"
        }
        title={value}
      >
        {value === "" ? (
          <span className="italic text-muted-foreground">
            {t("settings.conflictEmptyValue")}
          </span>
        ) : (
          value
        )}
      </p>
    </div>
  );
}

/**
 * Resolution dialog for drafts that collided with a baseline change: the
 * backend config changed (e.g. via CLI or another window) while unsaved
 * draft edits were held on the settings page. Each key can keep the draft
 * value (overwrites on Save) or adopt the new on-disk value.
 */
export function SettingsConflictDialog({
  open,
  conflicts,
  onResolveOne,
  onResolveAll,
  onClose,
  t,
}: SettingsConflictDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("settings.conflictDialogTitle")}</DialogTitle>
          <DialogDescription>
            {t("settings.conflictDialogDesc", { count: conflicts.length })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {conflicts.map((conflict) => (
            <div
              key={conflict.key}
              className="rounded-md border p-3"
              data-conflict-key={conflict.key}
            >
              <div className="mb-2 flex items-center gap-2">
                <span className="text-sm font-medium">
                  {conflict.labelKey ? t(conflict.labelKey) : conflict.key}
                </span>
                {conflict.section ? (
                  <Badge variant="outline" className="text-[10px]">
                    {t(`settings.sections.${conflict.section}`)}
                  </Badge>
                ) : null}
              </div>
              <div className="flex items-center gap-4">
                <ConflictValue
                  label={t("settings.conflictColumnYours")}
                  value={conflict.draftValue}
                  highlight="mine"
                  t={t}
                />
                <ConflictValue
                  label={t("settings.conflictColumnTheirs")}
                  value={conflict.baselineValue}
                  highlight="theirs"
                  t={t}
                />
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onResolveOne(conflict.key, "keep-mine")}
                  >
                    <Check className="mr-1 h-3.5 w-3.5" />
                    {t("settings.conflictKeepMine")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onResolveOne(conflict.key, "take-theirs")}
                  >
                    <Undo2 className="mr-1 h-3.5 w-3.5" />
                    {t("settings.conflictTakeTheirs")}
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onResolveAll("keep-mine")}
            >
              {t("settings.conflictKeepAllMine")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onResolveAll("take-theirs")}
            >
              {t("settings.conflictTakeAllTheirs")}
            </Button>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
