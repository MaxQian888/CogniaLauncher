"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ExternalLink, Plus, SquareTerminal, Star } from "lucide-react";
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
import { useTerminalStore } from "@/lib/stores/terminal";
import { useTerminal } from "@/hooks/terminal/use-terminal";
import { useLocale } from "@/components/providers/locale-provider";
import {
  DashboardClickableRow,
  DashboardEmptyState,
  DashboardStatusBadge,
} from "@/components/dashboard/dashboard-primitives";
import { cn } from "@/lib/utils";

interface TerminalLauncherWidgetProps {
  showRecent?: boolean;
  buttonCount?: number;
}

export function TerminalLauncherWidget({
  showRecent = true,
  buttonCount = 4,
}: TerminalLauncherWidgetProps) {
  const { t } = useLocale();
  const profiles = useTerminalStore((s) => s.profiles);
  const defaultProfileId = useTerminalStore((s) => s.defaultProfileId);
  const recentlyLaunchedIds = useTerminalStore((s) => s.recentlyLaunchedIds);
  const { launchProfile, launchingProfileId } = useTerminal({ t });

  const quickProfiles = useMemo(() => {
    const ordered: typeof profiles = [];
    const seen = new Set<string>();
    if (defaultProfileId) {
      const def = profiles.find((p) => p.id === defaultProfileId);
      if (def) {
        ordered.push(def);
        seen.add(def.id);
      }
    }
    for (const id of recentlyLaunchedIds) {
      if (seen.has(id)) continue;
      const profile = profiles.find((p) => p.id === id);
      if (profile) {
        ordered.push(profile);
        seen.add(profile.id);
      }
      if (ordered.length >= buttonCount) break;
    }
    if (ordered.length < buttonCount) {
      for (const profile of profiles) {
        if (seen.has(profile.id)) continue;
        ordered.push(profile);
        seen.add(profile.id);
        if (ordered.length >= buttonCount) break;
      }
    }
    return ordered;
  }, [profiles, defaultProfileId, recentlyLaunchedIds, buttonCount]);

  const recentList = useMemo(() => {
    if (!showRecent) return [];
    return recentlyLaunchedIds
      .filter((id) => !quickProfiles.some((p) => p.id === id))
      .map((id) => profiles.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .slice(0, 3);
  }, [recentlyLaunchedIds, profiles, quickProfiles, showRecent]);

  const hasProfiles = profiles.length > 0;

  return (
    <Card data-testid="terminal-launcher-widget">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <SquareTerminal className="h-4 w-4" />
          {t("dashboard.widgets.terminalLauncher")}
        </CardTitle>
        <CardDescription>
          {hasProfiles && defaultProfileId
            ? profiles.find((p) => p.id === defaultProfileId)?.name ??
              t("dashboard.widgets.terminalLauncherDesc")
            : t("dashboard.widgets.terminalLauncherDesc")}
        </CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="icon" aria-label={t("dashboard.widgets.terminalLauncherManage")}>
            <Link href="/terminal">
              <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className={cn(!hasProfiles && "pb-0")}>
        {hasProfiles ? (
          <div className="space-y-3">
            <div className={cn("grid gap-2", `grid-cols-${Math.min(buttonCount, 4)}`)}>
              {quickProfiles.map((profile) => {
                const isDefault = profile.id === defaultProfileId;
                const isLaunching = launchingProfileId === profile.id;
                return (
                  <Button
                    key={profile.id}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void launchProfile(profile.id)}
                    disabled={isLaunching}
                    className="relative h-auto flex-col gap-1 py-2"
                    data-testid={`terminal-launch-${profile.id}`}
                  >
                    {isDefault ? (
                      <Star className="absolute right-1 top-1 h-3 w-3 fill-amber-400 text-amber-400" />
                    ) : null}
                    <SquareTerminal className="h-4 w-4" />
                    <span className="truncate text-xs">{profile.name}</span>
                  </Button>
                );
              })}
            </div>

            {recentList.length > 0 ? (
              <div className="space-y-1.5">
                {recentList.map((profile) => (
                  <DashboardClickableRow
                    key={profile.id}
                    onClick={() => void launchProfile(profile.id)}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <SquareTerminal className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate text-sm">{profile.name}</span>
                    </div>
                    <DashboardStatusBadge tone="muted">{profile.shellId}</DashboardStatusBadge>
                  </DashboardClickableRow>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <DashboardEmptyState
            icon={<SquareTerminal className="h-6 w-6" />}
            message={t("dashboard.widgets.terminalLauncherEmpty")}
            action={
              <Button asChild variant="default" size="sm">
                <Link href="/terminal">
                  <Plus className="mr-1 h-3 w-3" />
                  {t("dashboard.widgets.terminalLauncherNew")}
                </Link>
              </Button>
            }
          />
        )}
      </CardContent>
      {hasProfiles ? (
        <>
          <Separator />
          <CardFooter className="justify-between pt-3">
            <Button asChild variant="ghost" size="sm">
              <Link href="/terminal">{t("dashboard.widgets.terminalLauncherManage")}</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/terminal?action=new">
                <Plus className="mr-1 h-3 w-3" />
                {t("dashboard.widgets.terminalLauncherNew")}
              </Link>
            </Button>
          </CardFooter>
        </>
      ) : null}
    </Card>
  );
}
