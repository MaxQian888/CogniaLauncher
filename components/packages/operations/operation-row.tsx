"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle,
  Clock,
  Download,
  Loader2,
  PauseCircle,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { OperationRetryMenu } from "./operation-retry-menu";
import {
  isTerminalOperationStatus,
  type Operation,
  type OperationProgressEvent,
  type RetryMode,
} from "@/types/operations";

const KIND_ICON = {
  install: Download,
  uninstall: Trash2,
  update: ArrowUp,
} as const;

const STATUS_META: Record<
  Operation["status"],
  { icon: typeof Clock; className: string }
> = {
  in_queue: { icon: Clock, className: "text-muted-foreground" },
  running: { icon: Loader2, className: "text-blue-500" },
  succeeded: { icon: CheckCircle, className: "text-green-500" },
  failed: { icon: XCircle, className: "text-destructive" },
  canceled: { icon: X, className: "text-muted-foreground" },
  interrupted: { icon: PauseCircle, className: "text-yellow-600" },
};

export interface OperationRowProps {
  operation: Operation;
  progress?: OperationProgressEvent;
  onCancel: (id: string) => void;
  onRetry: (id: string, mode: RetryMode) => void;
  onPromote: (id: string) => void;
  onDemote: (id: string) => void;
}

export function OperationRow({
  operation,
  progress,
  onCancel,
  onRetry,
  onPromote,
  onDemote,
}: OperationRowProps) {
  const { t } = useLocale();
  const KindIcon = KIND_ICON[operation.kind];
  const statusMeta = STATUS_META[operation.status];
  const StatusIcon = statusMeta.icon;
  const isQueued = operation.status === "in_queue";
  const isRunning = operation.status === "running";
  const isTerminal = isTerminalOperationStatus(operation.status);
  const canRetry =
    operation.status === "failed" ||
    operation.status === "canceled" ||
    operation.status === "interrupted";

  const scopedName = operation.provider
    ? `${operation.provider}:${operation.package}`
    : operation.package;

  return (
    <div
      className="flex flex-col gap-2 rounded-md border px-3 py-2"
      data-testid={`operation-row-${operation.id}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <StatusIcon
            className={cn(
              "h-4 w-4 shrink-0",
              statusMeta.className,
              isRunning && "animate-spin",
            )}
          />
          <KindIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate text-sm font-medium" title={scopedName}>
            {scopedName}
          </span>
          {operation.version && (
            <Badge variant="outline" className="shrink-0 font-mono text-xs">
              {operation.version}
            </Badge>
          )}
          <Badge variant="secondary" className="shrink-0 text-xs">
            {t(`packages.operationStatus.${operation.status}`)}
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isQueued && (
            <>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => onPromote(operation.id)}
                title={t("packages.operationPromote")}
                data-testid={`operation-promote-${operation.id}`}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => onDemote(operation.id)}
                title={t("packages.operationDemote")}
                data-testid={`operation-demote-${operation.id}`}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
          {(isQueued || isRunning) && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => onCancel(operation.id)}
              title={t("packages.operationCancel")}
              data-testid={`operation-cancel-${operation.id}`}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
          {canRetry && (
            <OperationRetryMenu operationId={operation.id} onRetry={onRetry} />
          )}
        </div>
      </div>

      {isRunning && (
        <div className="flex flex-col gap-1">
          <Progress
            value={
              progress && progress.progressPercent > 0
                ? progress.progressPercent
                : undefined
            }
            className="h-1.5"
          />
          {progress?.message && (
            <span className="truncate text-xs text-muted-foreground">
              {progress.message}
            </span>
          )}
        </div>
      )}

      {isTerminal && operation.error && (
        <p className="break-all text-xs text-destructive">{operation.error}</p>
      )}
      {operation.status === "canceled" && (
        <p className="text-xs text-muted-foreground">
          {t("packages.operationCanceledHint")}
        </p>
      )}
    </div>
  );
}
