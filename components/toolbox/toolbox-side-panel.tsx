'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Keyboard,
  Lightbulb,
  Sparkles,
  Star,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DynamicIcon } from '@/components/ui/dynamic-icon';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolbox } from '@/hooks/toolbox/use-toolbox';
import { useToolboxMarketplace } from '@/hooks/toolbox/use-toolbox-marketplace';
import { formatRelativeUsedAt } from '@/lib/toolbox/relative-time';
import { getToolboxDetailPath } from '@/lib/toolbox-route';
import { ToolboxHoverPreview } from '@/components/toolbox/toolbox-hover-preview';
import { cn } from '@/lib/utils';

const HOVER_DEBOUNCE_MS = 120;

export interface ToolboxSidePanelProps {
  onOpenPreview?: (id: string) => void;
  onOpenFullPage?: (id: string) => void;
  onShowShortcuts?: () => void;
  className?: string;
}

export function ToolboxSidePanel({
  onOpenPreview,
  onOpenFullPage,
  onShowShortcuts,
  className,
}: ToolboxSidePanelProps) {
  const { t, locale } = useLocale();
  const {
    allTools,
    favorites,
    recentToolEntries,
    toolUseCounts,
    hoveredToolId,
    toggleFavorite,
  } = useToolbox();
  const { featuredListings, continuationHint } = useToolboxMarketplace();

  // Debounce hover so rapid pointer sweeps across the grid do not thrash the preview.
  const [debouncedHoverId, setDebouncedHoverId] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedHoverId(hoveredToolId), HOVER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [hoveredToolId]);

  const toolById = useMemo(() => new Map(allTools.map((tool) => [tool.id, tool])), [allTools]);
  const hoveredTool = debouncedHoverId ? toolById.get(debouncedHoverId) ?? null : null;
  const hoveredEntry = recentToolEntries.find((entry) => entry.id === debouncedHoverId);

  const recentResolved = useMemo(
    () =>
      recentToolEntries
        .map((entry) => {
          const tool = toolById.get(entry.id);
          return tool ? { tool, ts: entry.ts } : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    [recentToolEntries, toolById],
  );

  const favoriteResolved = useMemo(
    () =>
      favorites
        .map((id) => toolById.get(id))
        .filter((tool): tool is NonNullable<typeof tool> => Boolean(tool)),
    [favorites, toolById],
  );

  const tips: Array<{ key: string; icon: React.ReactNode }> = [
    { key: 'toolbox.sidePanel.tips.useSearchShortcut', icon: <Keyboard className="h-3.5 w-3.5" /> },
    { key: 'toolbox.sidePanel.tips.useArrowKeys', icon: <Keyboard className="h-3.5 w-3.5" /> },
    { key: 'toolbox.sidePanel.tips.toggleFavorite', icon: <Star className="h-3.5 w-3.5" /> },
    { key: 'toolbox.sidePanel.tips.openPreview', icon: <Lightbulb className="h-3.5 w-3.5" /> },
    { key: 'toolbox.sidePanel.tips.openFullPage', icon: <Lightbulb className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      data-testid="toolbox-side-panel"
      className={cn('flex h-full min-h-0 flex-col gap-3', className)}
    >
      <ToolboxHoverPreview
        tool={hoveredTool}
        useCount={hoveredTool ? toolUseCounts[hoveredTool.id] ?? 0 : 0}
        lastUsedAt={hoveredEntry?.ts}
        isFavorite={hoveredTool ? favorites.includes(hoveredTool.id) : false}
        onToggleFavorite={toggleFavorite}
        onOpenPreview={onOpenPreview}
        onOpenFullPage={onOpenFullPage}
        className="shrink-0"
      />

      {continuationHint && (
        <div
          data-testid="toolbox-side-panel-resume"
          className="shrink-0 rounded-md border bg-accent/30 p-3"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <p className="text-sm font-medium">{t('toolbox.marketplace.resumeTitle')}</p>
            <Badge variant="secondary" className="ml-auto text-[10px]">
              {t('toolbox.marketplace.resumeBadge')}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('toolbox.marketplace.resumeDesc')}
          </p>
          <div className="mt-2">
            {continuationHint.toolId ? (
              <Button size="sm" asChild data-testid="toolbox-side-panel-resume-open">
                <Link href={getToolboxDetailPath(continuationHint.toolId)}>
                  {t('toolbox.marketplace.openInstalledTool')}
                </Link>
              </Button>
            ) : (
              <Button size="sm" variant="outline" asChild data-testid="toolbox-side-panel-resume-manage">
                <Link href="/toolbox/plugins">{t('toolbox.marketplace.managePlugin')}</Link>
              </Button>
            )}
          </div>
        </div>
      )}

      <Tabs defaultValue="recent" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="grid w-full shrink-0 grid-cols-4">
          <TabsTrigger value="recent" className="gap-1 px-1 text-xs">
            <Clock className="h-3 w-3" />
            {t('toolbox.sidePanel.tabs.recent')}
          </TabsTrigger>
          <TabsTrigger value="favorites" className="gap-1 px-1 text-xs">
            <Star className="h-3 w-3" />
            {t('toolbox.sidePanel.tabs.favorites')}
          </TabsTrigger>
          <TabsTrigger value="featured" className="gap-1 px-1 text-xs">
            <Sparkles className="h-3 w-3" />
            {t('toolbox.sidePanel.tabs.featured')}
          </TabsTrigger>
          <TabsTrigger value="tips" className="gap-1 px-1 text-xs">
            <Lightbulb className="h-3 w-3" />
            {t('toolbox.sidePanel.tabs.tips')}
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="recent"
          className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pt-2"
          data-testid="toolbox-side-panel-recent"
        >
          {recentResolved.length === 0 ? (
            <p className="px-1 py-4 text-center text-xs text-muted-foreground">
              {t('toolbox.sidePanel.recentEmpty')}
            </p>
          ) : (
            recentResolved.map(({ tool, ts }) => {
              const relative = formatRelativeUsedAt(ts, locale);
              return (
                <button
                  key={tool.id}
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent/30"
                  onClick={() => onOpenPreview?.(tool.id)}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-muted">
                    <DynamicIcon name={tool.icon} className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{tool.name}</span>
                    {relative && (
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {relative}
                      </span>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </TabsContent>

        <TabsContent
          value="favorites"
          className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pt-2"
          data-testid="toolbox-side-panel-favorites"
        >
          {favoriteResolved.length === 0 ? (
            <p className="px-1 py-4 text-center text-xs text-muted-foreground">
              {t('toolbox.sidePanel.favoritesEmpty')}
            </p>
          ) : (
            favoriteResolved.map((tool) => (
              <button
                key={tool.id}
                type="button"
                className="flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent/30"
                onClick={() => onOpenPreview?.(tool.id)}
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-muted">
                  <DynamicIcon name={tool.icon} className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate">{tool.name}</span>
                <Star className="h-3 w-3 shrink-0 fill-yellow-400 text-yellow-400" />
              </button>
            ))
          )}
        </TabsContent>

        <TabsContent
          value="featured"
          className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pt-2"
          data-testid="toolbox-side-panel-featured"
        >
          {featuredListings.length === 0 ? (
            <p className="px-1 py-4 text-center text-xs text-muted-foreground">
              {t('toolbox.sidePanel.featuredEmpty')}
            </p>
          ) : (
            <>
              {featuredListings.slice(0, 5).map((listing) => (
                <Link
                  key={listing.id}
                  href={`/toolbox/market/${encodeURIComponent(listing.id)}`}
                  className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-sm transition-colors hover:bg-accent/40"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{listing.name}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">
                      {listing.description}
                    </span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </Link>
              ))}
              <Button size="sm" variant="outline" className="w-full gap-1.5" asChild>
                <Link href="/toolbox/market">
                  <Wrench className="h-3.5 w-3.5" />
                  {t('toolbox.assistance.browseMarketplace')}
                </Link>
              </Button>
            </>
          )}
        </TabsContent>

        <TabsContent
          value="tips"
          className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pt-2"
          data-testid="toolbox-side-panel-tips"
        >
          {tips.map(({ key, icon }) => (
            <div
              key={key}
              className="flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs text-muted-foreground"
            >
              <span className="shrink-0">{icon}</span>
              {t(key)}
            </div>
          ))}
          {onShowShortcuts && (
            <Button
              size="sm"
              variant="outline"
              className="w-full gap-1.5"
              data-testid="toolbox-side-panel-show-shortcuts"
              onClick={onShowShortcuts}
            >
              <Keyboard className="h-3.5 w-3.5" />
              {t('toolbox.sidePanel.tips.showShortcuts')}
            </Button>
          )}
          <Badge variant="secondary" className="w-full justify-center py-1 text-[10px]">
            {t('toolbox.sidePanel.tips.onboardingEntry')}
          </Badge>
        </TabsContent>
      </Tabs>
    </div>
  );
}
