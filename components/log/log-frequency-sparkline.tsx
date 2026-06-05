"use client";

import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import { useLogStore } from "@/lib/stores/log";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";

interface LogFrequencySparklineProps {
  /** Width of the sparkline in CSS pixels */
  width?: number;
  /** Height of the sparkline in CSS pixels */
  height?: number;
  /** Window size in seconds (default 60s) */
  windowSeconds?: number;
  /** Number of buckets to render */
  bucketCount?: number;
  /** Refresh interval to slide the window (ms) */
  refreshInterval?: number;
  className?: string;
}

function computeBuckets(
  logs: ReadonlyArray<{ timestamp: number }>,
  now: number,
  windowMs: number,
  bucketCount: number,
): number[] {
  const buckets = new Array(bucketCount).fill(0);
  const bucketMs = windowMs / bucketCount;
  const windowStart = now - windowMs;
  for (const log of logs) {
    if (log.timestamp < windowStart || log.timestamp > now) continue;
    const idx = Math.min(
      bucketCount - 1,
      Math.floor((log.timestamp - windowStart) / bucketMs),
    );
    buckets[idx] += 1;
  }
  return buckets;
}

/**
 * Compact sparkline showing log arrival rate over a recent time window.
 * Subscribes to the global log store and re-aggregates buckets on a ticker.
 */
export function LogFrequencySparkline({
  width = 96,
  height = 28,
  windowSeconds = 60,
  bucketCount = 30,
  refreshInterval = 1_000,
  className,
}: LogFrequencySparklineProps) {
  const { t } = useLocale();
  const logs = useLogStore((state) => state.logs);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), refreshInterval);
    return () => window.clearInterval(id);
  }, [refreshInterval]);

  const buckets = useMemo(
    () => computeBuckets(logs, now, windowSeconds * 1_000, bucketCount),
    [bucketCount, logs, now, windowSeconds],
  );

  const data = buckets.map((value, index) => ({ index, value }));
  const max = Math.max(1, ...buckets);
  const total = buckets.reduce((sum, value) => sum + value, 0);

  return (
    <div
      data-testid="log-frequency-sparkline"
      className={cn("inline-flex items-center gap-1.5", className)}
      role="img"
      aria-label={t("logs.sparkline.tooltip", { n: windowSeconds })}
      title={t("logs.sparkline.tooltip", { n: windowSeconds })}
    >
      <div style={{ width, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient
                id="log-sparkline-gradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="currentColor" stopOpacity={0.5} />
                <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Tooltip
              cursor={false}
              wrapperStyle={{ outline: "none" }}
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 6,
                fontSize: 11,
                padding: "4px 6px",
              }}
              formatter={(value) => [String(value ?? 0), t("logs.sparkline.events")]}
              labelFormatter={() => ""}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="currentColor"
              strokeWidth={1}
              fill="url(#log-sparkline-gradient)"
              isAnimationActive={false}
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <span className="text-[11px] tabular-nums text-muted-foreground">
        {total}/{windowSeconds}s
      </span>
      {/* keep `max` as a data attribute so tests can introspect scaling */}
      <span aria-hidden hidden data-testid="log-frequency-sparkline-max">
        {max}
      </span>
    </div>
  );
}
