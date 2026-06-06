"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useLocale } from "@/components/providers/locale-provider";
import { useOperationQueue } from "@/hooks/packages/use-operation-queue";
import { ListChecks, Minus, Plus, Trash2 } from "lucide-react";
import { OperationRow } from "./operation-row";

/** Right-side operation center: running / queued / finished sections with
 * parallelism stepper and clear-finished. */
export function OperationCenterSheet() {
  const { t } = useLocale();
  const {
    queued,
    running,
    finished,
    progressMap,
    parallelism,
    isPanelOpen,
    setPanelOpen,
    cancel,
    retry,
    promote,
    demote,
    clearFinished,
    setParallelism,
  } = useOperationQueue();

  const isEmpty =
    queued.length === 0 && running.length === 0 && finished.length === 0;

  return (
    <Sheet open={isPanelOpen} onOpenChange={setPanelOpen}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-md"
        data-testid="operation-center-sheet"
      >
        <SheetHeader>
          <SheetTitle>{t("packages.operationCenterTitle")}</SheetTitle>
          <SheetDescription>
            {t("packages.operationCenterDescription")}
          </SheetDescription>
        </SheetHeader>

        {/* Parallelism stepper */}
        <div className="flex items-center justify-between rounded-md border px-3 py-2">
          <div className="flex flex-col">
            <span className="text-sm font-medium">
              {t("packages.parallelism")}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("packages.parallelismDescription")}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              className="h-7 w-7"
              disabled={parallelism <= 1}
              onClick={() => void setParallelism(parallelism - 1)}
              data-testid="parallelism-decrease"
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="w-6 text-center font-mono text-sm">
              {parallelism}
            </span>
            <Button
              size="icon"
              variant="outline"
              className="h-7 w-7"
              disabled={parallelism >= 8}
              onClick={() => void setParallelism(parallelism + 1)}
              data-testid="parallelism-increase"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {isEmpty ? (
          <Empty className="border-none py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ListChecks />
              </EmptyMedia>
              <EmptyTitle>{t("packages.queueEmpty")}</EmptyTitle>
              <EmptyDescription>
                {t("packages.queueEmptyDescription")}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            {running.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2 text-sm font-medium">
                  {t("packages.operationsRunning")}
                  <Badge variant="secondary">{running.length}</Badge>
                </h3>
                {running.map((operation) => (
                  <OperationRow
                    key={operation.id}
                    operation={operation}
                    progress={progressMap[operation.id]}
                    onCancel={cancel}
                    onRetry={retry}
                    onPromote={promote}
                    onDemote={demote}
                  />
                ))}
              </section>
            )}

            {queued.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2 text-sm font-medium">
                  {t("packages.operationsQueued")}
                  <Badge variant="secondary">{queued.length}</Badge>
                </h3>
                {queued.map((operation) => (
                  <OperationRow
                    key={operation.id}
                    operation={operation}
                    progress={progressMap[operation.id]}
                    onCancel={cancel}
                    onRetry={retry}
                    onPromote={promote}
                    onDemote={demote}
                  />
                ))}
              </section>
            )}

            {finished.length > 0 && (
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-medium">
                    {t("packages.operationsFinished")}
                    <Badge variant="secondary">{finished.length}</Badge>
                  </h3>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void clearFinished()}
                    data-testid="clear-finished"
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    {t("packages.clearFinished")}
                  </Button>
                </div>
                {finished.map((operation) => (
                  <OperationRow
                    key={operation.id}
                    operation={operation}
                    progress={progressMap[operation.id]}
                    onCancel={cancel}
                    onRetry={retry}
                    onPromote={promote}
                    onDemote={demote}
                  />
                ))}
              </section>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
