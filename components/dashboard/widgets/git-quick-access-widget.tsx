"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, GitBranch, Pin, PinOff, Plus } from "lucide-react";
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
import { useGitRepoStore, type GitRepoStoreState } from "@/lib/stores/git";
import {
  DashboardClickableRow,
  DashboardEmptyState,
  DashboardSectionLabel,
  DashboardStatusBadge,
} from "@/components/dashboard/dashboard-primitives";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";

function basename(path: string): string {
  const cleaned = path.replace(/[/\\]+$/, "");
  const parts = cleaned.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}

function tildePath(path: string): string {
  if (typeof window === "undefined") return path;
  const home = (window as { __cognia_home__?: string }).__cognia_home__;
  if (home && path.startsWith(home)) {
    return "~" + path.slice(home.length);
  }
  return path;
}

interface GitQuickAccessWidgetProps {
  showPinned?: boolean;
  recentLimit?: number;
}

export function GitQuickAccessWidget({
  showPinned = true,
  recentLimit = 5,
}: GitQuickAccessWidgetProps) {
  const { t } = useLocale();
  const router = useRouter();
  const recentRepos = useGitRepoStore((s: GitRepoStoreState) => s.recentRepos);
  const pinnedRepos = useGitRepoStore((s: GitRepoStoreState) => s.pinnedRepos);
  const setLastRepo = useGitRepoStore((s: GitRepoStoreState) => s.setLastRepo);
  const pinRepo = useGitRepoStore((s: GitRepoStoreState) => s.pinRepo);
  const unpinRepo = useGitRepoStore((s: GitRepoStoreState) => s.unpinRepo);

  const recentDisplay = useMemo(() => {
    return recentRepos
      .filter((path: string) => !pinnedRepos.includes(path))
      .slice(0, recentLimit);
  }, [recentRepos, pinnedRepos, recentLimit]);

  const handleOpen = (path: string) => {
    setLastRepo(path);
    router.push("/git");
  };

  const hasAny = pinnedRepos.length > 0 || recentDisplay.length > 0;

  return (
    <Card data-testid="git-quick-access-widget">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <GitBranch className="h-4 w-4" />
          {t("dashboard.widgets.gitQuickAccess")}
        </CardTitle>
        <CardDescription>
          {recentRepos.length > 0
            ? t("dashboard.widgets.gitQuickAccessRecent")
            : t("dashboard.widgets.gitQuickAccessDesc")}
        </CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="icon" aria-label={t("dashboard.widgets.gitQuickAccessViewAll")}>
            <Link href="/git">
              <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className={cn("space-y-3", !hasAny && "pb-0")}>
        {showPinned && pinnedRepos.length > 0 ? (
          <div>
            <DashboardSectionLabel>
              {t("dashboard.widgets.gitQuickAccessPinned")}
            </DashboardSectionLabel>
            <div className="flex flex-wrap gap-1.5">
              {pinnedRepos.map((path: string) => (
                <button
                  key={path}
                  type="button"
                  className="group/chip flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-xs hover:bg-accent"
                  onClick={() => handleOpen(path)}
                  data-testid={`git-pinned-${basename(path)}`}
                  title={path}
                >
                  <Pin className="h-3 w-3 text-primary" />
                  <span className="font-medium">{basename(path)}</span>
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={t("dashboard.widgets.gitQuickAccessPinned")}
                    onClick={(event) => {
                      event.stopPropagation();
                      unpinRepo(path);
                    }}
                    className="opacity-0 transition-opacity group-hover/chip:opacity-100"
                  >
                    <PinOff className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {recentDisplay.length > 0 ? (
          <div className="space-y-1.5">
            {showPinned && pinnedRepos.length > 0 ? (
              <DashboardSectionLabel>
                {t("dashboard.widgets.gitQuickAccessRecent")}
              </DashboardSectionLabel>
            ) : null}
            {recentDisplay.map((path: string) => (
              <DashboardClickableRow
                key={path}
                onClick={() => handleOpen(path)}
                data-testid={`git-recent-${basename(path)}`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <GitBranch className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{basename(path)}</p>
                    <p className="truncate text-xs text-muted-foreground">{tildePath(path)}</p>
                  </div>
                </div>
                <DashboardStatusBadge tone="muted" className="shrink-0">
                  <Pin
                    className="h-3 w-3 cursor-pointer hover:text-primary"
                    onClick={(event) => {
                      event.stopPropagation();
                      pinRepo(path);
                    }}
                  />
                </DashboardStatusBadge>
              </DashboardClickableRow>
            ))}
          </div>
        ) : null}

        {!hasAny ? (
          <DashboardEmptyState
            icon={<GitBranch className="h-6 w-6" />}
            message={t("dashboard.widgets.gitQuickAccessEmpty")}
          />
        ) : null}
      </CardContent>
      {hasAny ? (
        <>
          <Separator />
          <CardFooter className="justify-between pt-3">
            <Button asChild variant="default" size="sm">
              <Link href="/git?action=clone">
                <Plus className="mr-1 h-3 w-3" />
                {t("dashboard.widgets.gitQuickAccessClone")}
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/git">{t("dashboard.widgets.gitQuickAccessViewAll")}</Link>
            </Button>
          </CardFooter>
        </>
      ) : null}
    </Card>
  );
}
