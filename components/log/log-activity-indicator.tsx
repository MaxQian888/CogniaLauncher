"use client";

import { useEffect, useRef, useState } from "react";
import { useLogStore } from "@/lib/stores/log";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";

const IDLE_THRESHOLD_MS = 2_000;
const IDLE_CHECK_INTERVAL_MS = 500;

export type LogActivityStatus = "receiving" | "paused" | "idle";

interface LogActivityIndicatorProps {
  className?: string;
  /** Render as a labeled chip vs bare dot */
  showLabel?: boolean;
}

/**
 * Live-status pulse dot that reflects whether the log stream is currently
 * receiving entries, paused by the user, or idle (no recent activity).
 *
 * Subscribes to the global log store and emits an accessible status via
 * role="status" + aria-live for screen readers.
 */
export function LogActivityIndicator({
  className,
  showLabel = true,
}: LogActivityIndicatorProps) {
  const { t } = useLocale();
  const paused = useLogStore((state) => state.paused);
  const logsLength = useLogStore((state) => state.logs.length);

  const lastSeenLengthRef = useRef(logsLength);
  const lastActivityAtRef = useRef<number>(0);
  const [activity, setActivity] = useState<Exclude<LogActivityStatus, "paused">>(
    "idle",
  );
  // "paused" wins over the timer-driven activity state; deriving it at render
  // avoids a synchronous setState inside the effect below.
  const status: LogActivityStatus = paused ? "paused" : activity;

  // Track new log arrivals and update activity timestamp
  useEffect(() => {
    if (logsLength > lastSeenLengthRef.current) {
      lastActivityAtRef.current = Date.now();
    }
    lastSeenLengthRef.current = logsLength;
  }, [logsLength]);

  // Compute activity (receiving / idle) on tick while not paused
  useEffect(() => {
    if (paused) return;

    const tick = () => {
      const elapsed = Date.now() - lastActivityAtRef.current;
      setActivity(elapsed < IDLE_THRESHOLD_MS ? "receiving" : "idle");
    };
    const id = window.setInterval(tick, IDLE_CHECK_INTERVAL_MS);
    tick();
    return () => window.clearInterval(id);
  }, [paused]);

  const dotClasses: Record<LogActivityStatus, string> = {
    receiving: "bg-emerald-500 animate-pulse",
    paused: "bg-amber-500",
    idle: "bg-muted-foreground/40",
  };

  const labelKey: Record<LogActivityStatus, string> = {
    receiving: "logs.activityReceiving",
    paused: "logs.activityPaused",
    idle: "logs.activityIdle",
  };

  return (
    <span
      role="status"
      aria-live="polite"
      data-testid="log-activity-indicator"
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn("h-2 w-2 rounded-full", dotClasses[status])}
      />
      {showLabel ? <span>{t(labelKey[status])}</span> : null}
    </span>
  );
}
