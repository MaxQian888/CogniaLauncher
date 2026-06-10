'use client';

import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FilterChip } from '@/components/ui/filter-chip';
import { useLocale } from '@/components/providers/locale-provider';
import { cn } from '@/lib/utils';
import type { ToolCategoryFilter } from '@/types/toolbox';
import type { ToolboxChipFilter as ChipFilterValue, ToolboxChipKey } from '@/types/toolbox-runtime';

export type { ToolboxChipKey };

const CATEGORY_DRIVEN: Record<string, ToolCategoryFilter> = {
  all: 'all',
  favorites: 'favorites',
  recent: 'recent',
  'most-used': 'most-used',
};

const CHIP_FILTER_DRIVEN: ReadonlySet<string> = new Set(['new', 'beta', 'builtin', 'plugin']);

/** The chip-driven members are exactly `ToolboxChipFilter` minus `all`'s category overlap. */
function isChipFilter(key: ToolboxChipKey): key is ChipFilterValue {
  return CHIP_FILTER_DRIVEN.has(key);
}

const CHIP_ORDER: ToolboxChipKey[] = [
  'all',
  'favorites',
  'recent',
  'most-used',
  'new',
  'beta',
  'builtin',
  'plugin',
];

const LABEL_KEY: Record<ToolboxChipKey, string> = {
  all: 'toolbox.chipFilter.all',
  favorites: 'toolbox.chipFilter.favorites',
  recent: 'toolbox.chipFilter.recent',
  'most-used': 'toolbox.chipFilter.mostUsed',
  new: 'toolbox.chipFilter.new',
  beta: 'toolbox.chipFilter.beta',
  builtin: 'toolbox.chipFilter.builtin',
  plugin: 'toolbox.chipFilter.plugin',
};

export interface ToolboxChipFilterProps {
  selectedCategory: ToolCategoryFilter;
  chipFilter: ChipFilterValue;
  onCategoryChange: (next: ToolCategoryFilter) => void;
  onChipFilterChange: (next: ChipFilterValue) => void;
  counts?: Partial<Record<ToolboxChipKey, number>>;
  className?: string;
}

function chipIsActive(
  key: ToolboxChipKey,
  selectedCategory: ToolCategoryFilter,
  chipFilter: ChipFilterValue,
): boolean {
  if (isChipFilter(key)) {
    return chipFilter === key;
  }
  return selectedCategory === CATEGORY_DRIVEN[key];
}

function applyChipChange(
  key: ToolboxChipKey,
  onCategoryChange: (next: ToolCategoryFilter) => void,
  onChipFilterChange: (next: ChipFilterValue) => void,
) {
  if (isChipFilter(key)) {
    onChipFilterChange(key);
  } else {
    onCategoryChange(CATEGORY_DRIVEN[key]);
    // Reset chip-driven filter so the category change is the user-visible effect.
    onChipFilterChange('all');
  }
}

export function ToolboxChipFilter({
  selectedCategory,
  chipFilter,
  onCategoryChange,
  onChipFilterChange,
  counts,
  className,
}: ToolboxChipFilterProps) {
  const { t } = useLocale();
  const showClear =
    selectedCategory !== 'all' || (chipFilter as string) !== 'all';

  return (
    <div
      className={cn('flex flex-wrap items-center gap-1.5', className)}
      data-testid="toolbox-chip-filter"
    >
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {t('toolbox.chipFilter.heading')}
      </span>

      {CHIP_ORDER.map((key) => {
        const count = counts?.[key];
        const active = chipIsActive(key, selectedCategory, chipFilter);
        return (
          <FilterChip
            key={key}
            testid={`toolbox-chip-${key}`}
            active={active}
            onClick={() => applyChipChange(key, onCategoryChange, onChipFilterChange)}
          >
            {t(LABEL_KEY[key])}
            {typeof count === 'number' && key !== 'all' && (
              <span className="ml-1 text-[10px] opacity-70 tabular-nums">
                {count}
              </span>
            )}
          </FilterChip>
        );
      })}

      {showClear && (
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 text-xs text-muted-foreground"
          data-testid="toolbox-chip-clear"
          onClick={() => {
            onCategoryChange('all');
            onChipFilterChange('all');
          }}
        >
          <X className="h-3 w-3 mr-1" />
          {t('toolbox.chipFilter.clearAll')}
        </Button>
      )}
    </div>
  );
}
