'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DynamicIcon } from '@/components/ui/dynamic-icon';
import { useLocale } from '@/components/providers/locale-provider';
import { cn } from '@/lib/utils';
import { getCategoryMeta } from '@/lib/constants/toolbox';
import { formatRelativeUsedAt } from '@/lib/toolbox/relative-time';
import { Maximize2, MousePointer2, Play, Plug, Star } from 'lucide-react';
import type { UnifiedTool } from '@/hooks/toolbox/use-toolbox';
import type { ToolCategory } from '@/types/toolbox';

export interface ToolboxHoverPreviewProps {
  tool: UnifiedTool | null;
  useCount?: number;
  lastUsedAt?: number;
  isFavorite?: boolean;
  onToggleFavorite?: (id: string) => void;
  onOpenPreview?: (id: string) => void;
  onOpenFullPage?: (id: string) => void;
  className?: string;
}

export function ToolboxHoverPreview({
  tool,
  useCount = 0,
  lastUsedAt,
  isFavorite = false,
  onToggleFavorite,
  onOpenPreview,
  onOpenFullPage,
  className,
}: ToolboxHoverPreviewProps) {
  const { t, locale } = useLocale();

  if (!tool) {
    return (
      <div
        data-testid="toolbox-hover-preview-idle"
        className={cn(
          'flex h-full min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-center',
          className,
        )}
      >
        <MousePointer2 className="h-5 w-5 text-muted-foreground/50" />
        <p className="text-xs text-muted-foreground">
          {t('toolbox.sidePanel.hoverPreviewIdle')}
        </p>
      </div>
    );
  }

  const category = getCategoryMeta(tool.category as ToolCategory);
  const relative = lastUsedAt ? formatRelativeUsedAt(lastUsedAt, locale) : null;

  return (
    <div
      data-testid="toolbox-hover-preview"
      className={cn('flex flex-col gap-3 rounded-lg border p-4', className)}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
            category?.color,
          )}
        >
          <DynamicIcon name={tool.icon} className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium">{tool.name}</span>
            {!tool.isBuiltIn && (
              <Badge variant="outline" className="shrink-0 gap-0.5 px-1 py-0 text-[10px]">
                <Plug className="h-2.5 w-2.5" />
                {t('toolbox.plugin.external')}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {tool.description}
          </p>
        </div>
        {onToggleFavorite && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            aria-label={
              isFavorite ? t('toolbox.actions.unfavorite') : t('toolbox.actions.favorite')
            }
            onClick={() => onToggleFavorite(tool.id)}
          >
            <Star
              className={cn('h-3.5 w-3.5', isFavorite && 'fill-yellow-400 text-yellow-400')}
            />
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        {category && <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">{t(category.nameKey)}</Badge>}
        {useCount > 0 && (
          <span data-testid="toolbox-hover-preview-usecount" className="tabular-nums">
            {useCount}x
          </span>
        )}
        {relative && (
          <span data-testid="toolbox-hover-preview-lastused">
            {t('toolbox.sidePanel.lastUsed', { relative })}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {onOpenPreview && (
          <Button
            size="sm"
            className="h-7 flex-1 gap-1.5 px-2 text-xs"
            onClick={() => onOpenPreview(tool.id)}
          >
            <Play className="h-3 w-3" />
            {t('toolbox.actions.open')}
          </Button>
        )}
        {onOpenFullPage && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 flex-1 gap-1.5 px-2 text-xs"
            onClick={() => onOpenFullPage(tool.id)}
          >
            <Maximize2 className="h-3 w-3" />
            {t('toolbox.actions.openFullPage')}
          </Button>
        )}
      </div>
    </div>
  );
}
