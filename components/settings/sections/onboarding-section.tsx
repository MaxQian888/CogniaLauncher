"use client";

import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { BUBBLE_HINTS } from "@/lib/constants/onboarding";
import { useOnboardingStore } from "@/lib/stores/onboarding";
import { getOnboardingSurfaceState } from "@/lib/onboarding-surface";
import { SectionWrapper } from "./section-wrapper";
import type { SectionChromeProps } from "./types";

/**
 * Extracted from the inline OnboardingSettingsCard previously in app/settings/page.tsx.
 * Preserves all functionality: Resume / Rerun / Start tour buttons + Bubble Hints
 * management (enable / reset / dismiss-all).
 */
export function OnboardingSection({ ...chrome }: SectionChromeProps) {
  const {
    mode,
    completed,
    skipped,
    sessionState,
    canResume,
    tourCompleted,
    dismissedHints,
    hintsEnabled,
    sessionSummary,
    resetOnboarding,
    resumeOnboarding,
    startTour,
    resetHints,
    setHintsEnabled,
    dismissAllHints,
  } = useOnboardingStore();
  const { t } = chrome;
  const onboardingSurface = getOnboardingSurfaceState({
    mode,
    completed,
    skipped,
    sessionState,
    canResume,
    tourCompleted,
    sessionSummary,
  });
  const modeLabel = mode
    ? t(
        mode === "quick"
          ? "settings.onboardingModeQuick"
          : "settings.onboardingModeDetailed",
      )
    : null;

  return (
    <SectionWrapper id="onboarding" withReset={false} forceNoChanges {...chrome}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row gap-3">
          {onboardingSurface.showResumeAction && (
            <Button
              onClick={() => {
                resumeOnboarding();
                toast.info(t("settings.onboardingResumeSuccess"));
              }}
            >
              {t("settings.onboardingResume")}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => {
              resetOnboarding();
              toast.success(t("settings.onboardingResetSuccess"));
            }}
          >
            <RotateCcw className="h-4 w-4 mr-2" />
            {t("settings.onboardingRerun")}
          </Button>
          {onboardingSurface.showStartTourAction && (
            <Button
              variant="outline"
              onClick={() => {
                startTour();
                toast.info(t("settings.onboardingTourStarted"));
              }}
            >
              {t("settings.onboardingStartTour")}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {t("settings.onboardingRerunModeHint")}
        </p>
        {onboardingSurface.hasBeenThrough && onboardingSurface.statusKey && (
          <p className="text-xs text-muted-foreground">
            {t(onboardingSurface.statusKey)}
            {modeLabel ? ` · ${modeLabel}` : ""}
            {onboardingSurface.showResumableStatus
              ? ` · ${t("settings.onboardingStatusResumable")}`
              : ""}
            {tourCompleted ? ` · ${t("settings.onboardingTourDone")}` : ""}
          </p>
        )}

        <Separator />

        {/* Bubble Hints Controls */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">{t("settings.hintsTitle")}</p>
              <p className="text-xs text-muted-foreground">
                {t("settings.hintsDesc")}
              </p>
            </div>
            <Switch checked={hintsEnabled} onCheckedChange={setHintsEnabled} />
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                resetHints();
                toast.success(t("settings.hintsResetSuccess"));
              }}
              disabled={dismissedHints.length === 0}
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              {t("settings.hintsReset")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                dismissAllHints(BUBBLE_HINTS.map((h) => h.id));
                toast.success(t("settings.hintsDismissAllSuccess"));
              }}
              disabled={dismissedHints.length >= BUBBLE_HINTS.length}
            >
              {t("settings.hintsDismissAll")}
            </Button>
          </div>
          {dismissedHints.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("settings.hintsDismissedCount").replace(
                "{count}",
                String(dismissedHints.length),
              )}
            </p>
          )}
        </div>
      </div>
    </SectionWrapper>
  );
}
