'use client';

import { CheckSquare, Download, Star, StarOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolboxSelection } from '@/hooks/toolbox/use-toolbox-selection';
import { toast } from 'sonner';

export interface ToolboxBatchToolbarProps {
  /** Ids of all tools currently visible under the active filters. */
  visibleToolIds: string[];
}

export function ToolboxBatchToolbar({ visibleToolIds }: ToolboxBatchToolbarProps) {
  const { t } = useLocale();
  const {
    isSelecting,
    selectedToolIds,
    exitSelection,
    selectAll,
    clearSelection,
    bulkFavorite,
    bulkUnfavorite,
    bulkExportSelection,
  } = useToolboxSelection();

  if (!isSelecting || selectedToolIds.length === 0) return null;

  return (
    <div
      data-testid="toolbox-batch-toolbar"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border bg-card p-3 shadow-lg animate-in slide-in-from-bottom-4 fade-in duration-200"
    >
      <div className="flex items-center gap-2 text-sm">
        <CheckSquare className="h-4 w-4 text-muted-foreground" />
        <span className="font-medium tabular-nums">
          {t('toolbox.batch.selectedCount', {
            count: selectedToolIds.length,
            total: visibleToolIds.length,
          })}
        </span>
      </div>

      <Separator orientation="vertical" className="h-6" />

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          data-testid="toolbox-batch-favorite"
          onClick={() => {
            bulkFavorite();
            toast.success(t('toolbox.batch.bulkFavorite'));
          }}
        >
          <Star className="mr-1 h-4 w-4" />
          {t('toolbox.batch.bulkFavorite')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          data-testid="toolbox-batch-unfavorite"
          onClick={() => {
            bulkUnfavorite();
            toast.success(t('toolbox.batch.bulkUnfavorite'));
          }}
        >
          <StarOff className="mr-1 h-4 w-4" />
          {t('toolbox.batch.bulkUnfavorite')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          data-testid="toolbox-batch-export"
          onClick={async () => {
            const fileName = await bulkExportSelection();
            if (!fileName) return;
            toast.success(t('toolbox.importExport.successExport'), {
              description: fileName,
            });
          }}
        >
          <Download className="mr-1 h-4 w-4" />
          {t('toolbox.batch.exportSelection')}
        </Button>
      </div>

      <Separator orientation="vertical" className="h-6" />

      <div className="flex items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          data-testid="toolbox-batch-select-all"
          onClick={() => selectAll(visibleToolIds)}
        >
          {t('toolbox.batch.selectAll')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-testid="toolbox-batch-clear"
          onClick={clearSelection}
        >
          {t('toolbox.batch.clear')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-testid="toolbox-batch-exit"
          aria-label={t('toolbox.batch.exit')}
          onClick={exitSelection}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
