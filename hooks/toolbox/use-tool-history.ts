'use client';

import { useCallback } from 'react';
import { useToolHistoryStore } from '@/lib/stores/toolbox-history';
import type { ToolHistoryEntry } from '@/types/toolbox-runtime';

const EMPTY: ToolHistoryEntry[] = [];

interface ToolHistoryInput {
  input?: string;
  output: string;
  summary: string;
}

/** Per-tool I/O history backed by the toolbox-history store. */
export function useToolHistory(toolId: string) {
  const entries = useToolHistoryStore((s) => s.byTool[toolId] ?? EMPTY);
  const pushEntry = useToolHistoryStore((s) => s.pushEntry);
  const clearTool = useToolHistoryStore((s) => s.clearTool);

  const push = useCallback(
    (entry: ToolHistoryInput) => pushEntry(toolId, entry),
    [pushEntry, toolId],
  );
  const clear = useCallback(() => clearTool(toolId), [clearTool, toolId]);

  return { entries, push, clear };
}
