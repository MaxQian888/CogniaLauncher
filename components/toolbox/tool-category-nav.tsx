'use client';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useLocale } from '@/components/providers/locale-provider';
import { cn } from '@/lib/utils';
import { TOOL_CATEGORIES } from '@/lib/constants/toolbox';
import { Star, Clock, Eraser, LayoutGrid, TrendingUp } from 'lucide-react';
import { DynamicIcon } from '@/components/ui/dynamic-icon';
import type { LucideIcon } from 'lucide-react';
import type { ToolCategoryMeta, ToolCategoryFilter } from '@/types/toolbox';

interface ToolCategoryNavProps {
  selectedCategory: ToolCategoryFilter;
  onSelectCategory: (cat: ToolCategoryFilter) => void;
  categoryToolCounts: Map<string, number>;
  totalToolCount: number;
  favoritesCount: number;
  recentCount: number;
  mostUsedCount?: number;
  dynamicCategories?: ToolCategoryMeta[];
  /** Tablet (md~lg) icon-only mode: hide labels and counts, keep tooltips. */
  iconOnly?: boolean;
  /** Management footer actions; omitted entries hide the corresponding button. */
  onClearRecent?: () => void;
  onClearFavorites?: () => void;
}

interface NavEntryProps {
  selected: boolean;
  disabled?: boolean;
  iconOnly: boolean;
  label: string;
  count?: number;
  showZeroCount?: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  testid?: string;
}

function NavEntry({
  selected,
  disabled,
  iconOnly,
  label,
  count,
  showZeroCount = false,
  onClick,
  icon,
  testid,
}: NavEntryProps) {
  const button = (
    <Button
      variant={selected ? 'secondary' : 'ghost'}
      className={cn(
        'h-8 w-full',
        iconOnly ? 'justify-center px-0' : 'justify-start gap-2 px-3',
        disabled && 'opacity-50',
      )}
      onClick={onClick}
      disabled={disabled}
      data-testid={testid}
      aria-label={label}
    >
      {icon}
      {!iconOnly && <span className="flex-1 text-left text-sm">{label}</span>}
      {!iconOnly && typeof count === 'number' && (count > 0 || showZeroCount) && (
        <Badge variant="secondary" className="h-5 min-w-5 px-1 text-[10px]">
          {count}
        </Badge>
      )}
    </Button>
  );

  if (!iconOnly) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right" className="text-xs">
        {label}
        {typeof count === 'number' && count > 0 ? ` · ${count}` : ''}
      </TooltipContent>
    </Tooltip>
  );
}

export function ToolCategoryNavContent({
  selectedCategory,
  onSelectCategory,
  categoryToolCounts,
  totalToolCount,
  favoritesCount,
  recentCount,
  mostUsedCount = 0,
  dynamicCategories = [],
  iconOnly = false,
  onClearRecent,
  onClearFavorites,
}: ToolCategoryNavProps) {
  const { t } = useLocale();

  const specialEntries: Array<{
    key: ToolCategoryFilter;
    labelKey: string;
    count: number;
    Icon: LucideIcon;
    iconClass?: string;
  }> = [
    {
      key: 'favorites',
      labelKey: 'toolbox.categories.favorites',
      count: favoritesCount,
      Icon: Star,
      iconClass: 'text-yellow-500',
    },
    {
      key: 'recent',
      labelKey: 'toolbox.categories.recent',
      count: recentCount,
      Icon: Clock,
      iconClass: 'text-muted-foreground',
    },
    {
      key: 'most-used',
      labelKey: 'toolbox.categories.mostUsed',
      count: mostUsedCount,
      Icon: TrendingUp,
      iconClass: 'text-muted-foreground',
    },
  ];

  const hasManagement = Boolean(onClearRecent || onClearFavorites);

  return (
    <nav
      className={cn('space-y-1 py-2', iconOnly ? 'px-1' : 'pr-2')}
      aria-label="Tool categories"
      data-icononly={iconOnly}
    >
      {specialEntries.map(({ key, labelKey, count, Icon, iconClass }) => (
        <NavEntry
          key={key}
          testid={`tool-category-${key}`}
          selected={selectedCategory === key}
          iconOnly={iconOnly}
          label={t(labelKey)}
          count={count}
          onClick={() => onSelectCategory(key)}
          icon={<Icon className={cn('h-4 w-4', iconClass)} />}
        />
      ))}

      <Separator className="my-2" />

      <NavEntry
        testid="tool-category-all"
        selected={selectedCategory === 'all'}
        iconOnly={iconOnly}
        label={t('toolbox.categories.all')}
        count={totalToolCount}
        showZeroCount
        onClick={() => onSelectCategory('all')}
        icon={<LayoutGrid className="h-4 w-4" />}
      />

      <Separator className="my-2" />

      {TOOL_CATEGORIES.map((cat) => {
        const count = categoryToolCounts.get(cat.id) ?? 0;
        // Hide categories with no tools (e.g. not-yet-populated network/system/data/...).
        if (count === 0) return null;
        return (
          <NavEntry
            key={cat.id}
            testid={`tool-category-${cat.id}`}
            selected={selectedCategory === cat.id}
            iconOnly={iconOnly}
            label={t(cat.nameKey)}
            count={count}
            showZeroCount
            onClick={() => onSelectCategory(cat.id)}
            icon={<DynamicIcon name={cat.icon} className="h-4 w-4" fallback={LayoutGrid} />}
          />
        );
      })}

      {dynamicCategories.length > 0 && <Separator className="my-2" />}

      {dynamicCategories.map((cat) => {
        const count = categoryToolCounts.get(cat.id) ?? 0;
        return (
          <NavEntry
            key={cat.id}
            testid={`tool-category-${cat.id}`}
            selected={selectedCategory === cat.id}
            iconOnly={iconOnly}
            label={cat.nameKey}
            count={count}
            showZeroCount
            onClick={() => onSelectCategory(cat.id as ToolCategoryFilter)}
            icon={<DynamicIcon name={cat.icon} className="h-4 w-4" fallback={LayoutGrid} />}
          />
        );
      })}

      {hasManagement && (
        <>
          <Separator className="my-2" />
          {!iconOnly && (
            <p className="px-3 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {t('toolbox.nav.manageHeading')}
            </p>
          )}
          {onClearRecent && (
            <NavEntry
              testid="tool-category-clear-recent"
              selected={false}
              disabled={recentCount === 0}
              iconOnly={iconOnly}
              label={t('toolbox.nav.clearRecent')}
              onClick={onClearRecent}
              icon={<Eraser className="h-4 w-4 text-muted-foreground" />}
            />
          )}
          {onClearFavorites && (
            <NavEntry
              testid="tool-category-clear-favorites"
              selected={false}
              disabled={favoritesCount === 0}
              iconOnly={iconOnly}
              label={t('toolbox.nav.clearFavorites')}
              onClick={onClearFavorites}
              icon={<Star className="h-4 w-4 text-muted-foreground" />}
            />
          )}
        </>
      )}
    </nav>
  );
}

export function ToolCategoryNav(props: ToolCategoryNavProps) {
  return (
    <div data-testid="tool-category-nav-scroll" className="min-h-0 flex-1 overflow-y-auto">
      <ToolCategoryNavContent {...props} />
    </div>
  );
}
