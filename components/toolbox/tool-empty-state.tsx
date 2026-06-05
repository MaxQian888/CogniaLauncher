'use client';

import type { ReactNode } from 'react';
import { useLocale } from '@/components/providers/locale-provider';
import { DynamicIcon } from '@/components/ui/dynamic-icon';
import { SearchX, Star, History } from 'lucide-react';
import type { UnifiedTool } from '@/hooks/toolbox/use-toolbox';

interface ToolEmptyStateProps {
  type: 'no-results' | 'no-favorites' | 'no-recent';
  actions?: ReactNode;
  /** Recommended tools shown under the empty message ("maybe you were looking for"). */
  recommendations?: UnifiedTool[];
  onOpenRecommendation?: (id: string) => void;
}

const RECOMMENDATION_TITLE_KEY: Record<ToolEmptyStateProps['type'], string> = {
  'no-results': 'toolbox.recommendations.similarTitle',
  'no-favorites': 'toolbox.recommendations.mostUsedTitle',
  'no-recent': 'toolbox.recommendations.newestTitle',
};

export function ToolEmptyState({
  type,
  actions,
  recommendations,
  onOpenRecommendation,
}: ToolEmptyStateProps) {
  const { t } = useLocale();

  const config = {
    'no-results': {
      titleKey: 'toolbox.empty.noResultsTitle',
      descKey: 'toolbox.empty.noResultsDesc',
      Icon: SearchX,
    },
    'no-favorites': {
      titleKey: 'toolbox.empty.noFavoritesTitle',
      descKey: 'toolbox.empty.noFavoritesDesc',
      Icon: Star,
    },
    'no-recent': {
      titleKey: 'toolbox.empty.noRecentTitle',
      descKey: 'toolbox.empty.noRecentDesc',
      Icon: History,
    },
  }[type];

  const Icon = config.Icon;
  const hasRecommendations = (recommendations?.length ?? 0) > 0;

  return (
    <div
      data-testid="tool-empty-state"
      className="flex min-h-full flex-col items-center justify-center px-4 py-16 text-center rounded-xl border border-dashed"
    >
      <Icon className="h-12 w-12 text-muted-foreground/40 mb-4" />
      <h3 className="text-lg font-medium text-muted-foreground">{t(config.titleKey)}</h3>
      <p className="text-sm text-muted-foreground/70 mt-1 max-w-sm">{t(config.descKey)}</p>
      <p className="text-xs text-muted-foreground/60 mt-2">{t('toolbox.empty.tip')}</p>

      {hasRecommendations && (
        <div className="mt-6 w-full max-w-md" data-testid="tool-empty-state-recommendations">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t(RECOMMENDATION_TITLE_KEY[type])}
          </p>
          <div className="flex flex-col gap-1.5">
            {recommendations!.map((tool) => (
              <button
                key={tool.id}
                type="button"
                data-testid={`tool-empty-recommendation-${tool.id}`}
                className="flex items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-accent/30"
                onClick={() => onOpenRecommendation?.(tool.id)}
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-muted">
                  <DynamicIcon name={tool.icon} className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{tool.name}</span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {tool.description}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {actions ? <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  );
}
