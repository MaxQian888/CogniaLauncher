'use client';

import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS as DndCss } from '@dnd-kit/utilities';
import { ToolCard } from '@/components/toolbox/tool-card';
import { cn } from '@/lib/utils';
import type { UnifiedTool } from '@/types/toolbox-runtime';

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
  /** When set, cards become drag-sortable (favorites view): move active over over. */
  onReorder?: (activeId: string, overId: string) => void;
}

interface ToolItemWrapperProps {
  toolId: string;
  isActive: boolean;
  sortable: boolean;
  className: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onDoubleClick?: () => void;
  children: ReactNode;
}

function SortableToolItem({
  toolId,
  isActive,
  className,
  children,
  ...handlers
}: Omit<ToolItemWrapperProps, 'sortable'>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: toolId,
  });
  return (
    <div
      ref={setNodeRef}
      data-tool-id={toolId}
      data-active={isActive || undefined}
      style={{ transform: DndCss.Transform.toString(transform), transition }}
      className={cn(className, isDragging && 'z-10 opacity-80')}
      {...attributes}
      {...listeners}
      {...handlers}
    >
      {children}
    </div>
  );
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
  onReorder,
}: ToolGridProps) {
  const favSet = useMemo(() => new Set(favorites), [favorites]);
  const selectedSet = useMemo(() => new Set(selectedToolIds ?? []), [selectedToolIds]);
  const rootRef = useRef<HTMLDivElement>(null);
  const reorderEnabled = Boolean(onReorder);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (over && active.id !== over.id) {
        onReorder?.(String(active.id), String(over.id));
      }
    },
    [onReorder],
  );

  // Keep the active card visible while navigating with arrow keys.
  useEffect(() => {
    if (!activeToolId || !rootRef.current) return;
    const el = rootRef.current.querySelector<HTMLElement>(
      `[data-tool-id="${CSS.escape(activeToolId)}"]`,
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeToolId]);

  const grid = (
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
        const itemClassName = cn(
          'min-w-0 rounded-xl outline-none',
          isActive && 'ring-2 ring-primary/60 ring-offset-2 ring-offset-background',
        );
        const card = (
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
        );

        if (reorderEnabled) {
          return (
            <SortableToolItem
              key={tool.id}
              toolId={tool.id}
              isActive={isActive}
              className={itemClassName}
              onMouseEnter={onHoverTool ? () => onHoverTool(tool.id) : undefined}
              onMouseLeave={onHoverTool ? () => onHoverTool(null) : undefined}
              onDoubleClick={onOpenFullPage ? () => onOpenFullPage(tool.id) : undefined}
            >
              {card}
            </SortableToolItem>
          );
        }

        return (
          <div
            key={tool.id}
            data-tool-id={tool.id}
            data-active={isActive || undefined}
            className={itemClassName}
            onMouseEnter={onHoverTool ? () => onHoverTool(tool.id) : undefined}
            onMouseLeave={onHoverTool ? () => onHoverTool(null) : undefined}
            onDoubleClick={onOpenFullPage ? () => onOpenFullPage(tool.id) : undefined}
          >
            {card}
          </div>
        );
      })}
    </div>
  );

  if (!reorderEnabled) return grid;

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={tools.map((tool) => tool.id)} strategy={rectSortingStrategy}>
        {grid}
      </SortableContext>
    </DndContext>
  );
}
