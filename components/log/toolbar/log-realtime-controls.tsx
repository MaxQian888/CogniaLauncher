"use client";

import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { LogActivityIndicator } from "../log-activity-indicator";
import { useLocale } from "@/components/providers/locale-provider";
import { ArrowDownToLine, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

interface LogRealtimeControlsProps {
  paused: boolean;
  onTogglePaused: () => void;
  autoScroll: boolean;
  onToggleAutoScroll: () => void;
  showActivity?: boolean;
  className?: string;
}

export function LogRealtimeControls({
  paused,
  onTogglePaused,
  autoScroll,
  onToggleAutoScroll,
  showActivity = true,
  className,
}: LogRealtimeControlsProps) {
  const { t } = useLocale();

  return (
    <div
      role="group"
      aria-label="Realtime log controls"
      className={cn("flex items-center gap-1.5", className)}
      data-testid="log-realtime-controls"
    >
      {showActivity ? (
        <LogActivityIndicator className="mr-1 hidden sm:inline-flex" />
      ) : null}
      <Tooltip>
        <TooltipTrigger asChild>
          <Toggle
            pressed={paused}
            onPressedChange={onTogglePaused}
            size="sm"
            className="h-8 w-8"
            aria-label={paused ? t("logs.resume") : t("logs.pause")}
            data-testid="log-realtime-pause"
          >
            {paused ? (
              <Play className="h-4 w-4 text-green-500" />
            ) : (
              <Pause className="h-4 w-4" />
            )}
          </Toggle>
        </TooltipTrigger>
        <TooltipContent>
          {paused ? t("logs.resume") : t("logs.pause")}
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Toggle
            pressed={autoScroll}
            onPressedChange={onToggleAutoScroll}
            size="sm"
            className="h-8 w-8"
            aria-label={
              autoScroll ? t("logs.autoScrollOn") : t("logs.autoScrollOff")
            }
            data-testid="log-realtime-auto-scroll"
          >
            <ArrowDownToLine
              className={cn(
                "h-4 w-4",
                autoScroll ? "text-primary" : "text-muted-foreground",
              )}
            />
          </Toggle>
        </TooltipTrigger>
        <TooltipContent>
          {autoScroll ? t("logs.autoScrollOn") : t("logs.autoScrollOff")}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
