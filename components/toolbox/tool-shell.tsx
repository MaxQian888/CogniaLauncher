'use client';

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FlaskConical, History, Send, Trash2 } from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolbox } from '@/hooks/toolbox/use-toolbox';
import { useToolHistory } from '@/hooks/toolbox/use-tool-history';
import { useToolboxStore } from '@/lib/stores/toolbox';
import { useToolHistoryStore } from '@/lib/stores/toolbox-history';
import { acceptsDataType } from '@/lib/toolbox/smart-detect';
import { getToolboxDetailPath } from '@/lib/toolbox-route';
import { formatRelativeUsedAt } from '@/lib/toolbox/relative-time';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolDataType } from '@/types/toolbox';
import type { ToolShellApi, UnifiedTool } from '@/types/toolbox-runtime';

export const ToolShellContext = createContext<ToolShellApi | null>(null);

interface ToolShellProps {
  tool: Pick<
    UnifiedTool,
    'id' | 'sampleInput' | 'producesDataType' | 'acceptedDataTypes' | 'sensitiveOutput' | 'suggestedNext'
  >;
  children: ReactNode;
}

/** Single-line, capped label for a history entry. */
function summarizeOutput(output: string): string {
  return output.replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function ToolShell({ tool, children }: ToolShellProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { allTools } = useToolbox();
  const consumePendingToolInput = useToolboxStore((s) => s.consumePendingToolInput);
  const setPendingToolInput = useToolboxStore((s) => s.setPendingToolInput);
  const { entries, clear, push } = useToolHistory(tool.id);

  const injectRef = useRef<((text: string) => void) | null>(null);
  const getOutputRef = useRef<(() => string) | null>(null);
  const pendingRef = useRef<string | null>(null);
  const [canInject, setCanInject] = useState(false);
  const [canSendTo, setCanSendTo] = useState(false);

  // Pull-model injection: the consumed payload (forwarded "send to..." input, or a
  // `?input=` deep link) is applied the moment the tool registers its inject handler
  // (which, since child effects run before parent effects, may be before or after
  // this effect — both orderings are handled).
  useEffect(() => {
    const pending = consumePendingToolInput(tool.id);
    let payload = pending?.payload ?? null;
    if (!payload && typeof window !== 'undefined') {
      const urlInput = new URLSearchParams(window.location.search).get('input');
      if (urlInput) payload = urlInput.slice(0, TOOLBOX_LIMITS.deeplinkChars);
    }
    pendingRef.current = payload;
    if (payload && injectRef.current) {
      injectRef.current(payload);
      pendingRef.current = null;
    }
  }, [consumePendingToolInput, tool.id]);

  const registerInject = useCallback((fn: ((text: string) => void) | null) => {
    injectRef.current = fn;
    setCanInject(Boolean(fn));
    if (fn && pendingRef.current !== null) {
      fn(pendingRef.current);
      pendingRef.current = null;
    }
  }, []);

  const registerGetOutput = useCallback((fn: (() => string) | null) => {
    getOutputRef.current = fn;
    setCanSendTo(Boolean(fn));
  }, []);

  // Record an I/O history snapshot (skipping sensitive output and consecutive
  // duplicates). Captured on send-to and when leaving the tool — pushEntry had
  // no production writer before this, so History was always empty.
  const captureHistory = useCallback(
    (output: string) => {
      if (!output || tool.sensitiveOutput) return;
      const latest = useToolHistoryStore.getState().byTool[tool.id]?.[0];
      if (latest && latest.output === output) return;
      push({ output, summary: summarizeOutput(output) });
    },
    [push, tool.id, tool.sensitiveOutput],
  );

  // Capture the final output when the tool unmounts (route change / tool switch).
  useEffect(() => {
    return () => {
      const output = getOutputRef.current?.();
      if (output) captureHistory(output);
    };
  }, [captureHistory]);

  const api = useMemo<ToolShellApi>(
    () => ({ toolId: tool.id, sampleInput: tool.sampleInput, registerInject, registerGetOutput }),
    [tool.id, tool.sampleInput, registerInject, registerGetOutput],
  );

  const sendTargets = useMemo(() => {
    if (!tool.producesDataType) return [];
    const produced = tool.producesDataType;
    const targets = allTools.filter(
      (candidate) =>
        candidate.id !== tool.id && acceptsDataType(candidate.acceptedDataTypes, produced),
    );
    // Pin the tool's declared suggestedNext targets first (registry order);
    // stable sort keeps the remaining targets' relative order.
    const suggested = tool.suggestedNext ?? [];
    if (suggested.length === 0) return targets;
    const rank = (id: string) => {
      const index = suggested.findIndex(
        (suggestedId) => id === suggestedId || id === `builtin:${suggestedId}`,
      );
      return index === -1 ? suggested.length : index;
    };
    return [...targets].sort((a, b) => rank(a.id) - rank(b.id));
  }, [allTools, tool.id, tool.producesDataType, tool.suggestedNext]);

  const handleSendTo = useCallback(
    (targetId: string, dataType?: ToolDataType) => {
      const output = getOutputRef.current?.() ?? '';
      if (!output) return;
      captureHistory(output);
      setPendingToolInput({
        targetToolId: targetId,
        payload: output,
        dataType,
        sourceToolId: tool.id,
        ts: Date.now(),
      });
      router.push(getToolboxDetailPath(targetId));
    },
    [captureHistory, router, setPendingToolInput, tool.id],
  );

  const showLoadExample = Boolean(tool.sampleInput) && canInject;
  const showSendTo = canSendTo && sendTargets.length > 0;
  const showHistory = !tool.sensitiveOutput && canInject;
  const showToolbar = showLoadExample || showSendTo || showHistory;

  return (
    <ToolShellContext.Provider value={api}>
      {showToolbar && (
        <div
          data-testid="tool-shell-toolbar"
          className="mb-3 flex flex-wrap items-center gap-1.5"
        >
          {showLoadExample && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              data-testid="tool-shell-load-example"
              onClick={() => injectRef.current?.(tool.sampleInput ?? '')}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {t('toolbox.shell.loadExample')}
            </Button>
          )}

          {showSendTo && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                  data-testid="tool-shell-send-to"
                >
                  <Send className="h-3.5 w-3.5" />
                  {t('toolbox.shell.sendTo')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
                <DropdownMenuLabel>{t('toolbox.shell.sendToHeading')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {sendTargets.map((target) => (
                  <DropdownMenuItem
                    key={target.id}
                    data-testid={`tool-shell-send-to-${target.id}`}
                    onSelect={() => handleSendTo(target.id, tool.producesDataType)}
                  >
                    {target.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {showHistory && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                  data-testid="tool-shell-history"
                >
                  <History className="h-3.5 w-3.5" />
                  {t('toolbox.shell.history')}
                  {entries.length > 0 && (
                    <Badge variant="secondary" className="ml-0.5 h-4 px-1 text-[10px]">
                      {entries.length}
                    </Badge>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-80 w-72 overflow-y-auto">
                <DropdownMenuLabel className="flex items-center justify-between">
                  {t('toolbox.shell.historyHeading')}
                  {entries.length > 0 && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      data-testid="tool-shell-history-clear"
                      aria-label={t('toolbox.shell.clearHistory')}
                      onClick={(event) => {
                        event.preventDefault();
                        clear();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {entries.length === 0 ? (
                  <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                    {t('toolbox.shell.historyEmpty')}
                  </p>
                ) : (
                  entries.map((entry) => (
                    <DropdownMenuItem
                      key={entry.id}
                      data-testid={`tool-shell-history-${entry.id}`}
                      onSelect={() => injectRef.current?.(entry.input ?? entry.output)}
                      className="flex flex-col items-start gap-0.5"
                    >
                      <span className="w-full truncate text-xs">{entry.summary}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {formatRelativeUsedAt(entry.ts, locale) ?? ''}
                      </span>
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
      {children}
    </ToolShellContext.Provider>
  );
}
