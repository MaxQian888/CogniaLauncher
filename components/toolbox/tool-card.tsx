'use client';

import { useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useLocale } from '@/components/providers/locale-provider';
import { cn } from '@/lib/utils';
import { getCategoryMeta } from '@/lib/constants/toolbox';
import { formatRelativeUsedAt } from '@/lib/toolbox/relative-time';
import { isTauri } from '@/lib/tauri';
import { Star, Sparkles, Plug, Monitor } from 'lucide-react';
import { DynamicIcon } from '@/components/ui/dynamic-icon';
import type { UnifiedTool } from '@/types/toolbox-runtime';

interface ToolCardProps {
  tool: UnifiedTool;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onOpen: (id: string) => void;
  viewMode: 'grid' | 'list';
  useCount?: number;
  /** ms timestamp of last usage; shows "last used X ago" in the use-count tooltip. */
  lastUsedAt?: number;
  /** Multi-select mode: render a checkbox and route clicks to selection toggle. */
  isSelecting?: boolean;
  isSelected?: boolean;
  onToggleSelected?: (id: string) => void;
}

const HEALTH_DOT_CLASS: Record<string, string> = {
  good: 'bg-emerald-500',
  warning: 'bg-amber-500',
  critical: 'bg-red-500',
};

function PluginHealthDot({ status }: { status?: string }) {
  if (!status || !(status in HEALTH_DOT_CLASS)) return null;
  return (
    <span
      data-testid="tool-card-health-dot"
      data-health={status}
      className={cn(
        'inline-block h-1.5 w-1.5 shrink-0 rounded-full',
        HEALTH_DOT_CLASS[status],
      )}
      aria-hidden="true"
    />
  );
}

function UseCountPill({
  useCount,
  lastUsedAt,
  locale,
  label,
}: {
  useCount: number;
  lastUsedAt?: number;
  locale: string;
  label: (relative: string) => string;
}) {
  if (useCount <= 0) return null;
  const relative = lastUsedAt ? formatRelativeUsedAt(lastUsedAt, locale) : null;
  const pill = (
    <Badge
      data-testid="tool-card-use-count"
      variant="secondary"
      className="text-[10px] px-1.5 py-0 bg-muted text-muted-foreground tabular-nums"
    >
      {useCount}x
    </Badge>
  );
  if (!relative) return pill;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{pill}</TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        {label(relative)}
      </TooltipContent>
    </Tooltip>
  );
}

export function ToolCard({
  tool,
  isFavorite,
  onToggleFavorite,
  onOpen,
  viewMode,
  useCount = 0,
  lastUsedAt,
  isSelecting = false,
  isSelected = false,
  onToggleSelected,
}: ToolCardProps) {
  const { t, locale } = useLocale();
  const category = getCategoryMeta(tool.category as import('@/types/toolbox').ToolCategory);

  const handleFavoriteClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onToggleFavorite(tool.id);
    },
    [tool.id, onToggleFavorite],
  );

  const handleCardClick = useCallback(() => {
    if (isSelecting) {
      onToggleSelected?.(tool.id);
      return;
    }
    onOpen(tool.id);
  }, [isSelecting, onToggleSelected, onOpen, tool.id]);

  const lastUsedLabel = useCallback(
    (relative: string) => t('toolbox.sidePanel.lastUsed', { relative }),
    [t],
  );

  const selectionCheckbox = isSelecting ? (
    <Checkbox
      data-testid="tool-card-select-checkbox"
      checked={isSelected}
      onCheckedChange={() => onToggleSelected?.(tool.id)}
      onClick={(e) => e.stopPropagation()}
      aria-label={t('toolbox.selection.checkboxLabel', { name: tool.name })}
      className="bg-background"
    />
  ) : null;

  if (viewMode === 'list') {
    return (
      <Card
        className={cn(
          'cursor-pointer transition-colors hover:bg-accent/50',
          isSelecting && isSelected && 'border-primary/60 bg-primary/5',
        )}
        onClick={handleCardClick}
      >
        <CardContent className="flex items-center gap-4 p-3">
          {selectionCheckbox}
          <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', category?.color)}>
            <DynamicIcon name={tool.icon} className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-medium truncate">{tool.name}</span>
              <PluginHealthDot status={tool.pluginHealthStatus} />
              {tool.isNew && (
                <Badge variant="secondary" className="shrink-0 gap-0.5 text-[10px] px-1.5 py-0 bg-green-500/10 text-green-600 dark:text-green-400">
                  <Sparkles className="h-2.5 w-2.5" />
                  {t('toolbox.badges.new')}
                </Badge>
              )}
              {tool.isBeta && (
                <Badge variant="secondary" className="shrink-0 text-[10px] px-1.5 py-0 bg-yellow-500/10 text-yellow-600 dark:text-yellow-400">
                  {t('toolbox.badges.beta')}
                </Badge>
              )}
              {tool.desktopOnly && !isTauri() && (
                <Badge
                  data-testid="tool-card-desktop-badge"
                  variant="secondary"
                  className="shrink-0 gap-0.5 text-[10px] px-1.5 py-0 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                >
                  <Monitor className="h-2.5 w-2.5" />
                  {t('toolbox.badges.desktopOnly')}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">{tool.description}</p>
          </div>
          <UseCountPill
            useCount={useCount}
            lastUsedAt={lastUsedAt}
            locale={locale}
            label={lastUsedLabel}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 active:scale-110 transition-transform duration-200"
                onClick={handleFavoriteClick}
              >
                <Star className={cn('h-4 w-4', isFavorite && 'fill-yellow-400 text-yellow-400')} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left" className="text-xs">
              {isFavorite ? t('toolbox.actions.unfavorite') : t('toolbox.actions.favorite')}
            </TooltipContent>
          </Tooltip>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      className={cn(
        'group/card relative cursor-pointer overflow-hidden transition-all hover:shadow-md hover:border-primary/30',
        isSelecting && isSelected && 'border-primary/60 bg-primary/5',
      )}
      onClick={handleCardClick}
    >
      <div className={cn('absolute inset-x-0 top-0 h-1', category?.color)} />
      <CardContent className="relative flex flex-col items-center gap-3 p-5 text-center">
        {isSelecting && (
          <div className="absolute top-2 left-2">{selectionCheckbox}</div>
        )}
        {tool.pluginHealthStatus && (
          <div className="absolute top-2.5 left-2.5">
            {!isSelecting && <PluginHealthDot status={tool.pluginHealthStatus} />}
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            'absolute top-2 right-2 h-7 w-7 opacity-0 group-hover/card:opacity-100 transition-all duration-200 active:scale-110',
            isFavorite && 'opacity-100',
          )}
          onClick={handleFavoriteClick}
        >
          <Star className={cn('h-3.5 w-3.5', isFavorite && 'fill-yellow-400 text-yellow-400')} />
        </Button>

        <div className={cn('flex h-12 w-12 items-center justify-center rounded-xl', category?.color)}>
          <DynamicIcon name={tool.icon} className="h-6 w-6" />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-center gap-1.5">
            <span className="font-medium text-sm">{tool.name}</span>
            {tool.isNew && (
              <Badge variant="secondary" className="gap-0.5 text-[10px] px-1 py-0 bg-green-500/10 text-green-600 dark:text-green-400">
                <Sparkles className="h-2.5 w-2.5" />
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
            {tool.description}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1">
            {!tool.isBuiltIn && (
              <Badge variant="outline" className="text-[10px] px-1 py-0 gap-0.5">
                <Plug className="h-2.5 w-2.5" />
                {t('toolbox.plugin.external')}
              </Badge>
            )}
            {tool.desktopOnly && !isTauri() && (
              <Badge
                data-testid="tool-card-desktop-badge"
                variant="secondary"
                className="gap-0.5 text-[10px] px-1 py-0 bg-blue-500/10 text-blue-600 dark:text-blue-400"
              >
                <Monitor className="h-2.5 w-2.5" />
                {t('toolbox.badges.desktopOnly')}
              </Badge>
            )}
            <UseCountPill
              useCount={useCount}
              lastUsedAt={lastUsedAt}
              locale={locale}
              label={lastUsedLabel}
            />
          </div>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="mt-1 h-7 px-3 text-xs opacity-0 transition-opacity group-hover/card:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(tool.id);
          }}
        >
          {t('toolbox.actions.open')}
        </Button>
      </CardContent>
    </Card>
  );
}
