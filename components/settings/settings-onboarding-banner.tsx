"use client";

import { Sparkles, X } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useOnboardingStore } from "@/lib/stores/onboarding";
import { getOnboardingSurfaceState } from "@/lib/onboarding-surface";
import type { TranslateFunction } from "@/types/settings";

interface SettingsOnboardingBannerProps {
  t: TranslateFunction;
}

/**
 * Lightweight progress nudge surfaced at the top of the settings page when the
 * user has not yet completed onboarding. Mirrors the visual pattern used by
 * components/about/update-banner.tsx (Card + primary-tinted border / bg) without
 * importing it directly, since the two banners live in unrelated domains.
 */
export function SettingsOnboardingBanner({ t }: SettingsOnboardingBannerProps) {
  const {
    mode,
    completed,
    skipped,
    sessionState,
    canResume,
    tourCompleted,
    sessionSummary,
    bannerDismissedAt,
    resumeOnboarding,
    setWizardOpen,
    dismissBanner,
  } = useOnboardingStore();

  const surface = getOnboardingSurfaceState({
    mode,
    completed,
    skipped,
    sessionState,
    canResume,
    tourCompleted,
    sessionSummary,
  });

  // The banner is a nudge — once the user has finished onboarding (or
  // explicitly dismissed it) it stays out of the way.
  if (completed || skipped || bannerDismissedAt) {
    return null;
  }

  // Nothing to say if the user has never started onboarding either; only show
  // the banner when there's actionable state to surface.
  if (!surface.hasBeenThrough && sessionState === "idle") {
    return null;
  }

  const handlePrimaryAction = () => {
    if (surface.showResumeAction) {
      resumeOnboarding();
    } else {
      setWizardOpen(true);
    }
  };

  return (
    <Card
      className="border-primary/30 bg-primary/5"
      role="status"
      aria-live="polite"
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              <span>{t("settings.onboardingBanner.title")}</span>
            </CardTitle>
            <CardDescription>
              {t("settings.onboardingBanner.description")}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            onClick={dismissBanner}
            aria-label={t("settings.onboardingBanner.dismiss")}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={handlePrimaryAction}>
          {surface.showResumeAction
            ? t("settings.onboardingResume")
            : t("settings.onboardingBanner.continue")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={dismissBanner}
        >
          {t("settings.onboardingBanner.later")}
        </Button>
      </CardContent>
    </Card>
  );
}
