"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";
import { DownloadCloud, ExternalLink } from "lucide-react";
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
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useDownloadStore } from "@/lib/stores/download";
import { useLocale } from "@/components/providers/locale-provider";
import {
  DashboardEmptyState,
  DashboardMetricGrid,
  DashboardMetricItem,
} from "@/components/dashboard/dashboard-primitives";
import { formatSpeed } from "@/lib/utils";

interface DownloadLiveWidgetProps {
  taskRowLimit?: number;
  showFailedOnly?: boolean;
}

export function DownloadLiveWidget({
  taskRowLimit = 3,
  showFailedOnly = false,
}: DownloadLiveWidgetProps) {
  const { t } = useLocale();
  const tasks = useDownloadStore((s) => s.tasks);
  const speedHistory = useDownloadStore((s) => s.speedHistory);

  const { activeCount, failedCount, queuedCount, activeTasks, currentSpeed } = useMemo(() => {
    let active = 0;
    let failed = 0;
    let queued = 0;
    const activeList = [];
    for (const task of tasks) {
      if (task.state === "downloading") {
        active += 1;
        if (activeList.length < taskRowLimit) {
          activeList.push(task);
        }
      }
      if (task.state === "failed") failed += 1;
      if (task.state === "queued") queued += 1;
    }
    const speed = speedHistory.length > 0 ? speedHistory[speedHistory.length - 1] : 0;
    return {
      activeCount: active,
      failedCount: failed,
      queuedCount: queued,
      activeTasks: showFailedOnly ? [] : activeList,
      currentSpeed: speed,
    };
  }, [tasks, speedHistory, taskRowLimit, showFailedOnly]);

  const chartData = useMemo(
    () => speedHistory.map((value, index) => ({ index, value })),
    [speedHistory],
  );

  const hasAnyActivity = activeCount + failedCount + queuedCount > 0 || speedHistory.length > 0;

  return (
    <Card data-testid="download-live-widget">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <DownloadCloud className="h-4 w-4" />
          {t("dashboard.widgets.downloadLive")}
        </CardTitle>
        <CardDescription>
          {`↓ ${formatSpeed(currentSpeed)} · ${activeCount} ${t("dashboard.widgets.downloadLiveActive")}${failedCount > 0 ? ` · ${failedCount} ${t("dashboard.widgets.downloadLiveFailed")}` : ""}`}
        </CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="icon" aria-label={t("dashboard.widgets.downloadLiveViewAll")}>
            <Link href="/downloads">
              <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <DashboardMetricGrid columns={4}>
          <DashboardMetricItem
            label={t("dashboard.widgets.downloadLiveSpeed")}
            value={
              <span className="text-base font-semibold tabular-nums">
                {formatSpeed(currentSpeed)}
              </span>
            }
          />
          <DashboardMetricItem
            label={t("dashboard.widgets.downloadLiveActive")}
            value={<span className="text-base font-semibold tabular-nums">{activeCount}</span>}
          />
          <DashboardMetricItem
            label={t("dashboard.widgets.downloadLiveQueued")}
            value={<span className="text-base font-semibold tabular-nums">{queuedCount}</span>}
          />
          <DashboardMetricItem
            label={t("dashboard.widgets.downloadLiveFailed")}
            value={
              <span className={`text-base font-semibold tabular-nums ${failedCount > 0 ? "text-destructive" : ""}`}>
                {failedCount}
              </span>
            }
          />
        </DashboardMetricGrid>

        {speedHistory.length > 1 ? (
          <div className="h-16 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="downloadLiveGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <YAxis hide />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="var(--color-primary)"
                  strokeWidth={1.5}
                  fill="url(#downloadLiveGradient)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : null}

        {activeTasks.length > 0 ? (
          <ul className="space-y-1.5">
            {activeTasks.map((task) => {
              const pct = Math.round((task.progress?.percent ?? 0) * 10) / 10;
              return (
                <li
                  key={task.id}
                  className="flex flex-col gap-1 rounded-lg border p-2"
                  data-testid={`download-live-task-${task.id}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium">{task.name}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {formatSpeed(task.progress?.speed ?? 0)}
                    </span>
                  </div>
                  <Progress value={pct} className="h-1" />
                </li>
              );
            })}
          </ul>
        ) : null}

        {!hasAnyActivity ? (
          <DashboardEmptyState
            icon={<DownloadCloud className="h-6 w-6" />}
            message={t("dashboard.widgets.downloadLiveEmpty")}
          />
        ) : null}
      </CardContent>
      <Separator />
      <CardFooter className="justify-end pt-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/downloads">{t("dashboard.widgets.downloadLiveViewAll")}</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
