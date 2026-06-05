'use client';

import {
  CalendarClock,
  Layers,
  Sparkles,
  Star,
  Wrench,
} from 'lucide-react';
import {
  DashboardMetricGrid,
  DashboardMetricItem,
} from '@/components/dashboard/dashboard-primitives';
import { useLocale } from '@/components/providers/locale-provider';
import { cn } from '@/lib/utils';

export interface ToolboxKpiStripProps {
  totalTools: number;
  builtInCount: number;
  pluginCount: number;
  favoritesCount: number;
  recentSevenDayCount: number;
  newToolsCount: number;
  onJumpFavorites?: () => void;
  onJumpRecent?: () => void;
  onJumpNew?: () => void;
  className?: string;
}

const ICON_CLASS = 'h-3.5 w-3.5';
const CLICKABLE_CLASS = 'transition-colors hover:bg-accent/40 cursor-pointer';

function ratioLabel(builtIn: number, total: number) {
  if (total === 0) return '0%';
  return `${Math.round((builtIn / total) * 100)}%`;
}

function metricKeyHandler(handler: (() => void) | undefined) {
  if (!handler) return undefined;
  return (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handler();
    }
  };
}

export function ToolboxKpiStrip({
  totalTools,
  builtInCount,
  pluginCount,
  favoritesCount,
  recentSevenDayCount,
  newToolsCount,
  onJumpFavorites,
  onJumpRecent,
  onJumpNew,
  className,
}: ToolboxKpiStripProps) {
  const { t } = useLocale();

  return (
    <DashboardMetricGrid
      columns={5}
      className={className}
      data-testid="toolbox-kpi-strip"
      aria-label="toolbox-kpi-strip"
    >
      <DashboardMetricItem
        data-testid="toolbox-kpi-total"
        label={t('toolbox.kpi.totalTools')}
        icon={<Wrench className={ICON_CLASS} />}
        value={
          <span className="flex items-baseline gap-2">
            <span>{totalTools}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {t('toolbox.kpi.totalToolsCaption', {
                builtIn: builtInCount,
                plugin: pluginCount,
              })}
            </span>
          </span>
        }
      />

      <DashboardMetricItem
        data-testid="toolbox-kpi-favorites"
        label={t('toolbox.kpi.favorites')}
        icon={<Star className={ICON_CLASS} />}
        value={
          <span className="flex items-baseline gap-2">
            <span>{favoritesCount}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {t('toolbox.kpi.favoritesCaption')}
            </span>
          </span>
        }
        role={onJumpFavorites ? 'button' : undefined}
        tabIndex={onJumpFavorites ? 0 : undefined}
        aria-label={t('toolbox.kpi.jumpToFavorites')}
        onClick={onJumpFavorites}
        onKeyDown={metricKeyHandler(onJumpFavorites)}
        className={cn(onJumpFavorites && CLICKABLE_CLASS)}
      />

      <DashboardMetricItem
        data-testid="toolbox-kpi-recent"
        label={t('toolbox.kpi.recentlyUsed')}
        icon={<CalendarClock className={ICON_CLASS} />}
        value={
          <span className="flex items-baseline gap-2">
            <span>{recentSevenDayCount}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {t('toolbox.kpi.recentlyUsedCaption')}
            </span>
          </span>
        }
        role={onJumpRecent ? 'button' : undefined}
        tabIndex={onJumpRecent ? 0 : undefined}
        aria-label={t('toolbox.kpi.jumpToRecent')}
        onClick={onJumpRecent}
        onKeyDown={metricKeyHandler(onJumpRecent)}
        className={cn(onJumpRecent && CLICKABLE_CLASS)}
      />

      <DashboardMetricItem
        data-testid="toolbox-kpi-new"
        label={t('toolbox.kpi.newTools')}
        icon={<Sparkles className={ICON_CLASS} />}
        value={
          <span className="flex items-baseline gap-2">
            <span
              className={cn(
                newToolsCount > 0 && 'text-emerald-600 dark:text-emerald-400',
              )}
            >
              {newToolsCount}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {t('toolbox.kpi.newToolsCaption')}
            </span>
          </span>
        }
        role={onJumpNew ? 'button' : undefined}
        tabIndex={onJumpNew ? 0 : undefined}
        aria-label={t('toolbox.kpi.jumpToNew')}
        onClick={onJumpNew}
        onKeyDown={metricKeyHandler(onJumpNew)}
        className={cn(onJumpNew && CLICKABLE_CLASS)}
      />

      <DashboardMetricItem
        data-testid="toolbox-kpi-builtin-ratio"
        label={t('toolbox.kpi.builtInRatio')}
        icon={<Layers className={ICON_CLASS} />}
        value={
          <span className="flex items-baseline gap-2">
            <span>{ratioLabel(builtInCount, totalTools)}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {t('toolbox.kpi.builtInRatioCaption')}
            </span>
          </span>
        }
      />
    </DashboardMetricGrid>
  );
}
