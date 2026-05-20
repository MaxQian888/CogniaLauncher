"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Megaphone,
  Sparkles,
  X,
} from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useChangelogStore } from "@/lib/stores/changelog";
import {
  CURRENT_APP_VERSION,
  getLatestChangelogEntry,
} from "@/lib/data/changelog";
import { useLocale } from "@/components/providers/locale-provider";
import {
  DashboardSectionLabel,
  DashboardStatusBadge,
} from "@/components/dashboard/dashboard-primitives";

export function ChangelogWhatsNewWidget() {
  const { t } = useLocale();
  const lastSeenVersion = useChangelogStore((s) => s.lastSeenVersion);
  const dismissWhatsNew = useChangelogStore((s) => s.dismissWhatsNew);
  const entry = useMemo(() => getLatestChangelogEntry(), []);
  const [fixesOpen, setFixesOpen] = useState(false);

  const isCurrent = lastSeenVersion === CURRENT_APP_VERSION;

  if (isCurrent) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Megaphone className="h-4 w-4" />
            {t("dashboard.widgets.changelogWhatsNew")}
          </CardTitle>
          <CardDescription>
            {t("dashboard.widgets.changelogWhatsNewEmpty")}
          </CardDescription>
        </CardHeader>
        <CardFooter className="pt-0">
          <Button asChild variant="ghost" size="sm">
            <Link href="/about">
              {t("dashboard.widgets.changelogWhatsNewViewAll")}
              <ArrowRight className="ml-1 h-3 w-3" />
            </Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card data-testid="changelog-whats-new-widget">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-primary" />
          {t("dashboard.widgets.changelogWhatsNew")}
          <DashboardStatusBadge tone="default" className="ml-1">
            v{entry.version}
          </DashboardStatusBadge>
        </CardTitle>
        <CardDescription>{entry.releasedAt}</CardDescription>
        <CardAction>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => dismissWhatsNew(CURRENT_APP_VERSION)}
            aria-label={t("dashboard.widgets.changelogWhatsNewDismiss")}
            data-testid="changelog-whats-new-dismiss"
          >
            <X className="h-4 w-4" />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {entry.highlights.length > 0 ? (
          <div>
            <DashboardSectionLabel>
              {t("dashboard.widgets.changelogWhatsNewHighlights")}
            </DashboardSectionLabel>
            <ul className="space-y-1.5">
              {entry.highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-sm leading-snug"
                >
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {entry.improvements.length > 0 ? (
          <div>
            <DashboardSectionLabel>
              {t("dashboard.widgets.changelogWhatsNewImprovements")}
            </DashboardSectionLabel>
            <ul className="ml-5 list-disc space-y-1 text-sm text-muted-foreground">
              {entry.improvements.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {entry.fixes.length > 0 ? (
          <div>
            <button
              type="button"
              onClick={() => setFixesOpen((open) => !open)}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              data-testid="changelog-whats-new-toggle-fixes"
            >
              {fixesOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              {t("dashboard.widgets.changelogWhatsNewFixes")} ({entry.fixes.length})
            </button>
            {fixesOpen ? (
              <ul className="mt-1.5 ml-5 list-disc space-y-1 text-xs text-muted-foreground">
                {entry.fixes.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </CardContent>
      <Separator />
      <CardFooter className="flex items-center justify-between pt-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/about">
            {t("dashboard.widgets.changelogWhatsNewViewAll")}
            <ArrowRight className="ml-1 h-3 w-3" />
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => dismissWhatsNew(CURRENT_APP_VERSION)}
        >
          {t("dashboard.widgets.changelogWhatsNewDismiss")}
        </Button>
      </CardFooter>
    </Card>
  );
}
