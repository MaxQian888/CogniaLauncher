"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";
import { Cpu, ExternalLink, Gauge, MemoryStick, Wifi, WifiOff } from "lucide-react";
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
import { useSystemStats } from "@/hooks/shared/use-system-stats";
import { useLocale } from "@/components/providers/locale-provider";
import {
  DashboardEmptyState,
  DashboardStatusBadge,
} from "@/components/dashboard/dashboard-primitives";
import { formatSize, formatSpeed, cn } from "@/lib/utils";

interface SystemMonitorWidgetProps {
  sampleIntervalMs?: number;
  historyPoints?: number;
  showNetwork?: boolean;
}

interface ChartDatum {
  index: number;
  cpu: number;
  memory: number;
  rx: number;
  tx: number;
}

export function SystemMonitorWidget({
  sampleIntervalMs = 2000,
  historyPoints = 30,
  showNetwork = true,
}: SystemMonitorWidgetProps) {
  const { t } = useLocale();
  const { current, history, isAvailable } = useSystemStats({
    sampleIntervalMs,
    historyPoints,
  });

  const chartData = useMemo<ChartDatum[]>(() => {
    return history.map((stats, index) => ({
      index,
      cpu: stats.cpu_percent,
      memory: stats.memory_total > 0 ? (stats.memory_used / stats.memory_total) * 100 : 0,
      rx: stats.net_rx_bytes_per_sec,
      tx: stats.net_tx_bytes_per_sec,
    }));
  }, [history]);

  if (!isAvailable || !current) {
    return (
      <Card data-testid="system-monitor-widget">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gauge className="h-4 w-4" />
            {t("dashboard.widgets.systemMonitor")}
          </CardTitle>
          <CardDescription>{t("dashboard.widgets.systemMonitorDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <DashboardEmptyState
            icon={<Gauge className="h-6 w-6" />}
            message={t("dashboard.widgets.systemMonitorEmpty")}
          />
        </CardContent>
      </Card>
    );
  }

  const memoryPercent =
    current.memory_total > 0 ? (current.memory_used / current.memory_total) * 100 : 0;

  return (
    <Card data-testid="system-monitor-widget">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Gauge className="h-4 w-4" />
          {t("dashboard.widgets.systemMonitor")}
          <DashboardStatusBadge tone={current.is_network_connected ? "success" : "danger"}>
            {current.is_network_connected ? (
              <span className="inline-flex items-center gap-1">
                <Wifi className="h-3 w-3" />
                {t("dashboard.widgets.systemMonitorOnline")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <WifiOff className="h-3 w-3" />
                {t("dashboard.widgets.systemMonitorOffline")}
              </span>
            )}
          </DashboardStatusBadge>
        </CardTitle>
        <CardDescription>{t("dashboard.widgets.systemMonitorDesc")}</CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="icon" aria-label={t("dashboard.widgets.systemMonitorViewDiagnostics")}>
            <Link href="/settings?tab=diagnostics">
              <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <MetricBlock
            icon={<Cpu className="h-3.5 w-3.5" />}
            label={t("dashboard.widgets.systemMonitorCpu")}
            value={`${current.cpu_percent.toFixed(0)}%`}
            progress={current.cpu_percent}
            chartData={chartData}
            chartKey="cpu"
          />
          <MetricBlock
            icon={<MemoryStick className="h-3.5 w-3.5" />}
            label={t("dashboard.widgets.systemMonitorMemory")}
            value={`${formatSize(current.memory_used)} / ${formatSize(current.memory_total)}`}
            progress={memoryPercent}
            chartData={chartData}
            chartKey="memory"
          />
          {showNetwork ? (
            <>
              <MetricBlock
                icon={<Wifi className="h-3.5 w-3.5" />}
                label={t("dashboard.widgets.systemMonitorNetDown")}
                value={formatSpeed(current.net_rx_bytes_per_sec)}
                chartData={chartData}
                chartKey="rx"
              />
              <MetricBlock
                icon={<Wifi className="h-3.5 w-3.5 rotate-180" />}
                label={t("dashboard.widgets.systemMonitorNetUp")}
                value={formatSpeed(current.net_tx_bytes_per_sec)}
                chartData={chartData}
                chartKey="tx"
              />
            </>
          ) : null}
        </div>
      </CardContent>
      <Separator />
      <CardFooter className="justify-end pt-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/settings?tab=diagnostics">
            {t("dashboard.widgets.systemMonitorViewDiagnostics")}
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

interface MetricBlockProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  progress?: number;
  chartData: ChartDatum[];
  chartKey: keyof Omit<ChartDatum, "index">;
}

function MetricBlock({ icon, label, value, progress, chartData, chartKey }: MetricBlockProps) {
  return (
    <div className="rounded-lg border p-2.5">
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <span className={cn("text-base font-semibold tabular-nums")}>{value}</span>
      </div>
      {typeof progress === "number" ? (
        <Progress value={Math.min(100, Math.max(0, progress))} className="mt-1.5 h-1" />
      ) : null}
      {chartData.length > 1 ? (
        <div className="mt-1.5 h-8 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <YAxis hide />
              <Area
                type="monotone"
                dataKey={chartKey}
                stroke="var(--color-primary)"
                strokeWidth={1}
                fill="var(--color-primary)"
                fillOpacity={0.15}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </div>
  );
}
