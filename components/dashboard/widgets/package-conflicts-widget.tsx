"use client";

import Link from "next/link";
import { AlertOctagon, CheckCircle2, ExternalLink, X } from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { usePackageStore } from "@/lib/stores/packages";
import { useLocale } from "@/components/providers/locale-provider";
import {
  DashboardEmptyState,
  DashboardStatusBadge,
} from "@/components/dashboard/dashboard-primitives";
import { useState } from "react";

interface PackageConflictsWidgetProps {
  hideWhenEmpty?: boolean;
  itemLimit?: number;
}

export function PackageConflictsWidget({
  hideWhenEmpty = false,
  itemLimit = 4,
}: PackageConflictsWidgetProps) {
  const { t } = useLocale();
  const pendingConflicts = usePackageStore((s) => s.pendingConflicts);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const visibleConflicts = pendingConflicts
    .filter((conflict) => !dismissed.has(conflict.package_name))
    .slice(0, itemLimit);
  const totalCount = pendingConflicts.length;
  const remaining = Math.max(0, pendingConflicts.length - visibleConflicts.length);

  if (totalCount === 0) {
    if (hideWhenEmpty) return null;
    return (
      <Card data-testid="package-conflicts-widget">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            {t("dashboard.widgets.packageConflicts")}
          </CardTitle>
          <CardDescription>{t("dashboard.widgets.packageConflictsDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <DashboardEmptyState
            icon={<CheckCircle2 className="h-6 w-6 text-emerald-500" />}
            message={t("dashboard.widgets.packageConflictsEmpty")}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="package-conflicts-widget">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertOctagon className="h-4 w-4 text-destructive" />
          {t("dashboard.widgets.packageConflicts")}
          <DashboardStatusBadge tone="danger">{totalCount}</DashboardStatusBadge>
        </CardTitle>
        <CardDescription>{t("dashboard.widgets.packageConflictsDesc")}</CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="icon" aria-label={t("dashboard.widgets.packageConflictsViewAll")}>
            <Link href="/packages">
              <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <Alert variant="destructive" className="border-destructive/40">
          <AlertOctagon className="h-4 w-4" />
          <AlertTitle>
            {t("dashboard.widgets.packageConflictsAlert", { count: totalCount })}
          </AlertTitle>
          <AlertDescription>
            {visibleConflicts.length > 0
              ? visibleConflicts[0]?.message ??
                t("dashboard.widgets.packageConflictsDesc")
              : null}
          </AlertDescription>
        </Alert>

        <ul className="space-y-1.5" aria-label={t("dashboard.widgets.packageConflicts")}>
          {visibleConflicts.map((conflict) => (
            <li
              key={conflict.package_name}
              className="flex w-full items-center justify-between gap-3 rounded-lg border p-3"
              data-testid={`package-conflict-${conflict.package_name}`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <AlertOctagon className="h-4 w-4 shrink-0 text-destructive" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {conflict.package_name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {conflict.versions.join(" ↔ ")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {conflict.required_by.length > 0 ? (
                  <DashboardStatusBadge tone="muted">
                    {conflict.required_by.length}
                  </DashboardStatusBadge>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  aria-label={t("dashboard.widgets.packageConflictsDismiss")}
                  onClick={() =>
                    setDismissed((prev) => new Set(prev).add(conflict.package_name))
                  }
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            </li>
          ))}
        </ul>

        {remaining > 0 ? (
          <p className="text-xs text-muted-foreground">+{remaining} more</p>
        ) : null}
      </CardContent>
      <Separator />
      <CardFooter className="justify-between pt-3">
        <Button asChild variant="default" size="sm">
          <Link href="/packages?tab=conflicts">
            {t("dashboard.widgets.packageConflictsResolveAll")}
          </Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/packages?tab=conflicts">
            {t("dashboard.widgets.packageConflictsViewAll")}
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
