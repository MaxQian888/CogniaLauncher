"use client";

import { Button } from "@/components/ui/button";
import { Save, AlertCircle, AlertTriangle } from "lucide-react";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { isMac } from "@/lib/platform";
import { cn } from "@/lib/utils";
import type { TranslateFunction } from "@/types/settings";

interface SettingsActionBarProps {
  hasChanges: boolean;
  totalPendingChanges: number;
  conflictCount: number;
  failedSaveCount: number;
  saving: boolean;
  canSave: boolean;
  canDiscard: boolean;
  onSave: () => void;
  onDiscard: () => void;
  t: TranslateFunction;
}

/**
 * Sticky bottom action bar. Slides in (via `aria-hidden`) when there are unsaved
 * changes; hidden otherwise so it doesn't permanently consume vertical space.
 * Visual pattern follows components/git/git-commit-graph.tsx — sticky bottom-0
 * with backdrop blur and a top border to separate from the content above.
 */
export function SettingsActionBar({
  hasChanges,
  totalPendingChanges,
  conflictCount,
  failedSaveCount,
  saving,
  canSave,
  canDiscard,
  onSave,
  onDiscard,
  t,
}: SettingsActionBarProps) {
  const visible = hasChanges || conflictCount > 0 || failedSaveCount > 0;

  // Compose the unsaved-count label, switching between singular/plural i18n keys
  // when localization providers care about that distinction.
  const countLabel =
    totalPendingChanges === 1
      ? t("settings.actionBar.unsavedCountSingle")
      : t("settings.actionBar.unsavedCount", {
          count: totalPendingChanges,
        });

  return (
    <div
      data-state={visible ? "open" : "closed"}
      aria-hidden={!visible}
      className={cn(
        // Sticky at the bottom of the scroll container; backdrop blur softens the
        // section text peeking through.
        "sticky bottom-0 z-30 -mx-4 mt-4 border-t bg-card/85 px-4 py-3 backdrop-blur-md md:-mx-6 md:px-6",
        // Slide in / out animation.
        "transition-all duration-200",
        visible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-full opacity-0",
      )}
      role="region"
      aria-label={t("settings.actionBar.title")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {totalPendingChanges > 0 && (
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <span
                className="h-2 w-2 rounded-full bg-amber-500"
                aria-hidden="true"
              />
              {countLabel}
            </span>
          )}
          {conflictCount > 0 && (
            <span className="flex items-center gap-1 text-orange-600 dark:text-orange-400">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {t("settings.actionBar.conflicts", { count: conflictCount })}
            </span>
          )}
          {failedSaveCount > 0 && (
            <span className="flex items-center gap-1 text-destructive">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {t("settings.actionBar.failedSaves", { count: failedSaveCount })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onDiscard}
            disabled={!canDiscard}
          >
            {t("settings.actionBar.discard")}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onSave}
            disabled={!canSave}
            className="gap-1.5"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving
              ? t("settings.saving")
              : t("settings.actionBar.save")}
            <KbdGroup className="ml-1 hidden sm:inline-flex">
              <Kbd className="bg-primary-foreground/20 text-primary-foreground">
                {isMac() ? "⌘" : "Ctrl"}
              </Kbd>
              <Kbd className="bg-primary-foreground/20 text-primary-foreground">S</Kbd>
            </KbdGroup>
          </Button>
        </div>
      </div>
    </div>
  );
}
