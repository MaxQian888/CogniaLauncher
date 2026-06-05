'use client';

import { useEffect, useMemo, useRef } from 'react';
import { ToolCard } from '@/components/toolbox/tool-card';
import { cn } from '@/lib/utils';
import type { UnifiedTool } from '@/hooks/toolbox/use-toolbox';

interface ToolGridProps {
  tools: UnifiedTool[];
  favorites: string[];
  viewMode: 'grid' | 'list';
  onToggleFavorite: (id: string) => void;
  onOpen: (id: string) => void;
  toolUseCounts?: Record<string, number>;
  /** ms timestamps of last usage, for the "last used" tooltip. */
  recentTimestampMap?: Map<string, number>;
  /** Roving keyboard focus: id of the currently highlighted tool. */
  activeToolId?: string | null;
  /** Fired when the pointer enters/leaves a card (id or null). */
  onHoverTool?: (id: string | null) => void;
  /** Open the full detail page (double-click). */
  onOpenFullPage?: (id: string) => void;
  /** Multi-select mode state + toggle. */
  isSelecting?: boolean;
  selectedToolIds?: string[];
  onToggleSelected?: (id: string) => void;
}

export function ToolGrid({
  tools,
  favorites,
  viewMode,
  onToggleFavorite,
  onOpen,
  toolUseCounts,
  recentTimestampMap,
  activeToolId,
  onHoverTool,
  onOpenFullPage,
  isSelecting = false,
  selectedToolIds,
  onToggleSelected,
}: ToolGridProps) {
  const favSet = useMemo(() => new Set(favorites), [favorites]);
  const selectedSet = useMemo(() => new Set(selectedToolIds ?? []), [selectedToolIds]);
  const rootRef = useRef<HTMLDivElement>(null);

  // Keep the active card visible while navigating with arrow keys.
  useEffect(() => {
    if (!activeToolId || !rootRef.current) return;
    const el = rootRef.current.querySelector<HTMLElement>(
      `[data-tool-id="${CSS.escape(activeToolId)}"]`,
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeToolId]);

  return (
    <div
      ref={rootRef}
      data-testid="tool-grid-root"
      className={cn(
        viewMode === 'grid'
          ? 'grid grid-cols-1 content-start gap-4 pb-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
          : 'flex flex-col gap-2 pb-4',
      )}
    >
      {tools.map((tool) => {
        const isActive = activeToolId === tool.id;
        return (
          <div
            key={tool.id}
            data-tool-id={tool.id}
            data-active={isActive || undefined}
            className={cn(
              'min-w-0 rounded-xl outline-none',
              isActive && 'ring-2 ring-primary/60 ring-offset-2 ring-offset-background',
            )}
            onMouseEnter={onHoverTool ? () => onHoverTool(tool.id) : undefined}
            onMouseLeave={onHoverTool ? () => onHoverTool(null) : undefined}
            onDoubleClick={onOpenFullPage ? () => onOpenFullPage(tool.id) : undefined}
          >
            <ToolCard
              tool={tool}
              isFavorite={favSet.has(tool.id)}
              onToggleFavorite={onToggleFavorite}
              onOpen={onOpen}
              viewMode={viewMode}
              useCount={toolUseCounts?.[tool.id] ?? 0}
              lastUsedAt={recentTimestampMap?.get(tool.id)}
              isSelecting={isSelecting}
              isSelected={selectedSet.has(tool.id)}
              onToggleSelected={onToggleSelected}
            />
          </div>
        );
      })}
    </div>
  );
}
