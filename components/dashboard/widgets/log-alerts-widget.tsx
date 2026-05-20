"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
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
import { useLogStore } from "@/lib/stores/log";
import { useLocale } from "@/components/providers/locale-provider";
import {
  DashboardEmptyState,
  DashboardMetricGrid,
  DashboardMetricItem,
} from "@/components/dashboard/dashboard-primitives";
import { cn } from "@/lib/utils";
import type { LogEntry, LogLevel } from "@/types/log";

const LEVEL_BAR_CLASS: Record<LogLevel, string> = {
  trace: "bg-muted",
  debug: "bg-muted",
  info: "bg-muted",
  warn: "bg-amber-500",
  error: "bg-destructive",
};

const SENSITIVE_TOKEN_REGEX = /(Bearer\s+[A-Za-z0-9._\-]+|ghp_[A-Za-z0-9]+|gh[oprs]_[A-Za-z0-9]+|sk-[A-Za-z0-9]+)/g;

function maskSensitive(message: string, maskPaths: boolean): string {
  let result = message.replace(SENSITIVE_TOKEN_REGEX, "[redacted]");
  if (maskPaths && typeof window !== "undefined") {
    const home = (window as { __cognia_home__?: string }).__cognia_home__;
    if (home && result.includes(home)) {
      result = result.split(home).join("~");
    }
  }
  return result;
}

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return `${Math.max(1, Math.floor(diff / 1000))}s`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  return `${Math.floor(diff / 86_400_000)}d`;
}

interface LogAlertsWidgetProps {
  itemLimit?: number;
  minLevel?: LogLevel;
  maskPaths?: boolean;
}

export function LogAlertsWidget({
  itemLimit = 5,
  minLevel = "warn",
  maskPaths = true,
}: LogAlertsWidgetProps) {
  const { t } = useLocale();
  const logs = useLogStore((s) => s.logs);
  const crashReports = useLogStore((s) => s.crashReports);

  const counts = useMemo(() => {
    let warn = 0;
    let error = 0;
    for (const log of logs) {
      if (log.level === "warn") warn += 1;
      else if (log.level === "error") error += 1;
    }
    return { warn, error, crash: crashReports.length };
  }, [logs, crashReports]);

  const alertEntries = useMemo<LogEntry[]>(() => {
    return logs
      .filter((log) => {
        if (minLevel === "error") return log.level === "error";
        return log.level === "warn" || log.level === "error";
      })
      .slice(-itemLimit)
      .reverse();
  }, [logs, minLevel, itemLimit]);

  const isAllClear =
    counts.warn === 0 && counts.error === 0 && counts.crash === 0;

  return (
    <Card data-testid="log-alerts-widget">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {isAllClear ? (
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          )}
          {t("dashboard.widgets.logAlerts")}
        </CardTitle>
        <CardDescription>{t("dashboard.widgets.logAlertsDesc")}</CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="icon" aria-label={t("dashboard.widgets.logAlertsViewAll")}>
            <Link href="/logs">
              <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <DashboardMetricGrid columns={3}>
          <DashboardMetricItem
            label={t("dashboard.widgets.logAlertsLevelWarn")}
            value={
              <span className={cn("text-lg font-semibold tabular-nums", counts.warn > 0 && "text-amber-600 dark:text-amber-400")}>
                {counts.warn}
              </span>
            }
          />
          <DashboardMetricItem
            label={t("dashboard.widgets.logAlertsLevelError")}
            value={
              <span className={cn("text-lg font-semibold tabular-nums", counts.error > 0 && "text-destructive")}>
                {counts.error}
              </span>
            }
          />
          <DashboardMetricItem
            label={t("dashboard.widgets.logAlertsLevelCrash")}
            value={
              <span className={cn("text-lg font-semibold tabular-nums", counts.crash > 0 && "text-destructive")}>
                {counts.crash}
              </span>
            }
          />
        </DashboardMetricGrid>

        {isAllClear ? (
          <DashboardEmptyState
            icon={<ShieldCheck className="h-6 w-6 text-emerald-500" />}
            message={t("dashboard.widgets.logAlertsEmpty")}
          />
        ) : (
          <ul className="space-y-1.5">
            {alertEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start gap-2 rounded-lg border p-2"
                data-testid={`log-alert-entry-${entry.id}`}
              >
                <span
                  className={cn(
                    "mt-1 h-full w-1 shrink-0 self-stretch rounded",
                    LEVEL_BAR_CLASS[entry.level],
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-sm">
                    {maskSensitive(entry.message, maskPaths)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {relativeTime(entry.timestamp)} ago
                    {entry.target ? ` · ${entry.target}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {!isAllClear ? (
        <>
          <Separator />
          <CardFooter className="justify-between pt-3">
            <Button asChild variant="ghost" size="sm">
              <Link href="/logs">{t("dashboard.widgets.logAlertsViewAll")}</Link>
            </Button>
          </CardFooter>
        </>
      ) : null}
    </Card>
  );
}
