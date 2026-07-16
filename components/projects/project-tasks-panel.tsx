"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  CheckCircle2,
  CircleSlash,
  FileCode2,
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  Square,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import { useProjectTasks } from "@/hooks/projects/use-project-tasks";
import type { TaskListEntry } from "@/types/tasks";

interface ProjectTasksPanelProps {
  projectPath: string;
  className?: string;
}

function freshnessBadge(
  entry: TaskListEntry,
  t: (key: string) => string,
): { label: string; className: string } | null {
  if (entry.upToDate === true) {
    return {
      label: t("projects.tasks.upToDate"),
      className:
        "bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300",
    };
  }
  if (entry.upToDate === false) {
    return {
      label: t("projects.tasks.stale"),
      className:
        "bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800 text-yellow-700 dark:text-yellow-300",
    };
  }
  return null;
}

/**
 * Project Tasks panel (mise `[tasks]` parity): lists the effective tasks of
 * the project's manifest chain (table + file tasks) with freshness badges,
 * runs one with live output, and surfaces the run outcome.
 */
export function ProjectTasksPanel({
  projectPath,
  className,
}: ProjectTasksPanelProps) {
  const { t } = useLocale();
  const {
    tasks,
    loading,
    running,
    output,
    lastReport,
    error,
    refresh,
    runTask,
    cancelRun,
  } = useProjectTasks(projectPath);
  const [showHidden, setShowHidden] = useState(false);

  const visible = tasks.filter((task) => showHidden || !task.hide);

  return (
    <Card className={cn(className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="h-4 w-4" />
              {t("projects.tasks.title")}
            </CardTitle>
            <CardDescription>{t("projects.tasks.description")}</CardDescription>
          </div>
          <div className="flex items-center gap-1">
            {tasks.some((task) => task.hide) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowHidden((prev) => !prev)}
              >
                {showHidden
                  ? t("projects.tasks.hideHidden")
                  : t("projects.tasks.showHidden")}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void refresh()}
              disabled={loading}
              aria-label={t("common.refresh")}
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {visible.length === 0 && !loading ? (
          <p className="text-sm text-muted-foreground">
            {t("projects.tasks.empty")}
          </p>
        ) : (
          <ul className="space-y-2">
            {visible.map((task) => {
              const freshness = freshnessBadge(task, t);
              const isRunning = running === task.name;
              return (
                <li
                  key={task.name}
                  className="flex items-center justify-between gap-3 rounded-md border p-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-mono text-sm font-medium">
                        {task.name}
                      </span>
                      {task.fileTask && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          </TooltipTrigger>
                          <TooltipContent>
                            {t("projects.tasks.fileTask")}
                          </TooltipContent>
                        </Tooltip>
                      )}
                      {freshness && (
                        <Badge
                          variant="outline"
                          className={cn("text-[10px]", freshness.className)}
                        >
                          {freshness.label}
                        </Badge>
                      )}
                      {task.depends.length > 0 && (
                        <span className="truncate text-xs text-muted-foreground">
                          ← {task.depends.join(", ")}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {task.description || task.run.join(" && ")}
                    </p>
                  </div>
                  {isRunning ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void cancelRun()}
                    >
                      <Square className="mr-1 h-3.5 w-3.5" />
                      {t("common.cancel")}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={running !== null}
                      onClick={() =>
                        void runTask(task.name, {
                          force: task.upToDate === true,
                        })
                      }
                    >
                      {running !== null ? (
                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="mr-1 h-3.5 w-3.5" />
                      )}
                      {t("projects.tasks.run")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {lastReport?.trustRequired && (
          <p className="text-sm text-yellow-700 dark:text-yellow-300">
            {t("projects.tasks.trustRequired")}
          </p>
        )}

        {(output.length > 0 || running) && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              {t("projects.tasks.output")}
            </p>
            <ScrollArea className="h-48 rounded-md border bg-muted/30">
              <pre className="p-2 font-mono text-xs leading-5">
                {output.map((line, index) => (
                  <div
                    key={index}
                    className={cn(
                      line.stream === "stderr" && "text-destructive",
                    )}
                  >
                    [{line.task}] {line.line}
                  </div>
                ))}
              </pre>
            </ScrollArea>
          </div>
        )}

        {lastReport && !lastReport.trustRequired && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {lastReport.outcomes.map((outcome) => (
              <Badge
                key={outcome.name}
                variant="outline"
                className={cn(
                  outcome.status.kind === "succeeded" &&
                    "border-green-200 text-green-700 dark:border-green-800 dark:text-green-300",
                  outcome.status.kind === "failed" &&
                    "border-red-200 text-red-700 dark:border-red-800 dark:text-red-300",
                )}
              >
                {outcome.status.kind === "succeeded" && (
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                )}
                {outcome.status.kind === "failed" && (
                  <XCircle className="mr-1 h-3 w-3" />
                )}
                {outcome.status.kind === "skipped" && (
                  <CircleSlash className="mr-1 h-3 w-3" />
                )}
                {outcome.name} · {outcome.durationMs}ms
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
