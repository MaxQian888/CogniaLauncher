"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useLocale } from "@/components/providers/locale-provider";
import { useLogStore } from "@/lib/stores/log";
import { LEVEL_LABELS, LEVEL_STYLES } from "@/lib/constants/log";
import { formatLogTimestamp } from "@/lib/log";
import { writeClipboard } from "@/lib/clipboard";
import { Bookmark, BookmarkCheck, Copy, FileJson } from "lucide-react";
import { toast } from "sonner";
import type { LogEntry } from "@/types/log";
import { cn } from "@/lib/utils";

const CONTEXT_RADIUS = 5;

function formatRelative(timestamp: number, now: number): string {
  const diff = Math.max(0, now - timestamp);
  if (diff < 1_000) return `${diff}ms ago`;
  if (diff < 60_000) return `${(diff / 1_000).toFixed(1)}s ago`;
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return `${Math.round(diff / 86_400_000)}d ago`;
}

interface LogEntryDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LogEntryDetailSheet({
  open,
  onOpenChange,
}: LogEntryDetailSheetProps) {
  const { t } = useLocale();
  const logs = useLogStore((state) => state.logs);
  const selectedEntryId = useLogStore((state) => state.selectedEntryId);
  const bookmarkedIds = useLogStore((state) => state.bookmarkedIds);
  const toggleBookmark = useLogStore((state) => state.toggleBookmark);
  const selectAdjacentEntry = useLogStore((state) => state.selectAdjacentEntry);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, [open]);

  const { entry, priorEntries, followingEntries } = useMemo(() => {
    const empty = {
      entry: null as LogEntry | null,
      priorEntries: [] as LogEntry[],
      followingEntries: [] as LogEntry[],
    };
    if (!selectedEntryId || !Array.isArray(logs)) {
      return empty;
    }
    const index = logs.findIndex((log) => log.id === selectedEntryId);
    if (index === -1) {
      return empty;
    }
    return {
      entry: logs[index],
      priorEntries: logs.slice(Math.max(0, index - CONTEXT_RADIUS), index),
      followingEntries: logs.slice(index + 1, index + 1 + CONTEXT_RADIUS),
    };
  }, [logs, selectedEntryId]);

  if (!entry) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b">
            <SheetTitle>{t("logs.detailDialog.title")}</SheetTitle>
          </SheetHeader>
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
            {t("logs.detailDialog.empty")}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  const bookmarked = bookmarkedIds.includes(entry.id);
  const style = LEVEL_STYLES[entry.level];
  const contextEntries = Object.entries(entry.context ?? {});

  const handleCopyMessage = async () => {
    try {
      await writeClipboard(entry.message);
      toast.success(t("logs.copySuccess"));
    } catch {
      toast.error(t("logs.copyFailed"));
    }
  };

  const handleCopyJson = async () => {
    try {
      await writeClipboard(JSON.stringify(entry, null, 2));
      toast.success(t("logs.copySuccess"));
    } catch {
      toast.error(t("logs.copyFailed"));
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        data-testid="log-entry-detail-sheet"
      >
        <SheetHeader className="border-b">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle>{t("logs.detailDialog.title")}</SheetTitle>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => selectAdjacentEntry("prev")}
                aria-label={t("logs.detailDialog.previous")}
                data-testid="log-entry-detail-prev"
              >
                ↑
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => selectAdjacentEntry("next")}
                aria-label={t("logs.detailDialog.next")}
                data-testid="log-entry-detail-next"
              >
                ↓
              </Button>
            </div>
          </div>
          <SheetDescription className="font-mono text-[11px] tabular-nums">
            {formatLogTimestamp(entry.timestamp)} ·{" "}
            {formatRelative(entry.timestamp, now)}
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-4 p-4">
            {/* Level + target meta */}
            <section className="flex flex-wrap items-center gap-2">
              <Badge
                variant={style.variant}
                className={cn("uppercase", style.className)}
              >
                {LEVEL_LABELS[entry.level]}
              </Badge>
              {entry.target ? (
                <Badge variant="outline" className="font-mono text-[10px]">
                  {entry.target}
                </Badge>
              ) : null}
              {entry.file ? (
                <Badge
                  variant="outline"
                  className="font-mono text-[10px]"
                  title={entry.file}
                >
                  {entry.file}
                  {entry.line != null ? `:${entry.line}` : ""}
                </Badge>
              ) : null}
            </section>

            {/* Message */}
            <section className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("logs.detailDialog.message")}
              </p>
              <pre className="rounded-md border bg-muted/40 p-3 text-xs leading-relaxed whitespace-pre-wrap break-all font-mono">
                {entry.message}
              </pre>
            </section>

            {/* Context */}
            {contextEntries.length > 0 ? (
              <>
                <Separator />
                <section className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("logs.detailDialog.context")}
                  </p>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
                    {contextEntries.map(([key, value]) => (
                      <div key={key} className="contents">
                        <dt className="font-mono text-muted-foreground">
                          {key}
                        </dt>
                        <dd className="font-mono break-all">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              </>
            ) : null}

            {/* Adjacent entries */}
            {priorEntries.length > 0 || followingEntries.length > 0 ? (
              <>
                <Separator />
                <section className="space-y-3">
                  {priorEntries.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t("logs.detailDialog.priorEntries")}
                      </p>
                      <ul
                        className="space-y-1 text-[11px] font-mono"
                        data-testid="log-entry-detail-prior"
                      >
                        {priorEntries.map((adj) => (
                          <AdjacentRow key={adj.id} entry={adj} />
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {followingEntries.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t("logs.detailDialog.followingEntries")}
                      </p>
                      <ul
                        className="space-y-1 text-[11px] font-mono"
                        data-testid="log-entry-detail-following"
                      >
                        {followingEntries.map((adj) => (
                          <AdjacentRow key={adj.id} entry={adj} />
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </section>
              </>
            ) : null}
          </div>
        </ScrollArea>

        <SheetFooter className="border-t p-3">
          <div className="flex w-full gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={handleCopyMessage}
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              {t("logs.copyEntry")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={handleCopyJson}
            >
              <FileJson className="mr-1.5 h-3.5 w-3.5" />
              {t("logs.detailDialog.copyJson")}
            </Button>
            <Button
              variant={bookmarked ? "secondary" : "outline"}
              size="sm"
              onClick={() => toggleBookmark(entry.id)}
              aria-label={t("logs.bookmark")}
            >
              {bookmarked ? (
                <BookmarkCheck className="h-3.5 w-3.5" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function AdjacentRow({ entry }: { entry: LogEntry }) {
  const style = LEVEL_STYLES[entry.level];
  return (
    <li
      className={cn(
        "flex items-start gap-2 rounded-md border border-border/60 bg-muted/30 px-2 py-1.5",
      )}
    >
      <span className="text-muted-foreground tabular-nums">
        {formatLogTimestamp(entry.timestamp)}
      </span>
      <span
        className={cn(
          "shrink-0 text-[10px] font-semibold uppercase",
          style.indicator.replace("bg-", "text-"),
        )}
      >
        {LEVEL_LABELS[entry.level]}
      </span>
      <span className="min-w-0 flex-1 truncate" title={entry.message}>
        {entry.message}
      </span>
    </li>
  );
}
