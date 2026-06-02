'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, Upload, TerminalSquare } from 'lucide-react';
import { ImportPreviewDialog } from './import-preview-dialog';
import type { SyncPanelProps } from './types';

export function SyncPanel({
  sources,
  syncPreview,
  syncPreviewLoading,
  onListSources,
  onPreviewImport,
  onApplyImport,
  onExport,
  onClearPreview,
  t,
}: SyncPanelProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [activeSource, setActiveSource] = useState<string | null>(null);

  useEffect(() => {
    void onListSources();
  }, [onListSources]);

  const handleImport = async (sourceId: string) => {
    setActiveSource(sourceId);
    setDialogOpen(true);
    await onPreviewImport(sourceId);
  };

  const handleApply = async (selections: string[]) => {
    if (activeSource) {
      await onApplyImport(activeSource, selections);
    }
    setDialogOpen(false);
    setActiveSource(null);
  };

  const handleCancel = () => {
    setDialogOpen(false);
    setActiveSource(null);
    onClearPreview();
  };

  return (
    <div className="space-y-3" data-testid="terminal-sync-panel">
      {sources.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">
          {t('terminal.syncSourceUnavailable')}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {sources.map((source) => (
            <li
              key={source.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
              data-testid={`sync-source-${source.id}`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <TerminalSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{source.name}</span>
                    {source.available ? (
                      <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                        {t('terminal.syncProfileCount', { count: source.profileCount })}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                        {t('terminal.syncSourceUnavailable')}
                      </Badge>
                    )}
                  </div>
                  {source.configPath && (
                    <p className="truncate text-xs text-muted-foreground" title={source.configPath}>
                      {source.configPath}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={!source.available}
                  onClick={() => handleImport(source.id)}
                >
                  <Download className="mr-1 h-3 w-3" />
                  {t('terminal.syncImport')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  disabled={!source.available}
                  onClick={() => onExport(source.id)}
                >
                  <Upload className="mr-1 h-3 w-3" />
                  {t('terminal.syncExport')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ImportPreviewDialog
        open={dialogOpen}
        preview={syncPreview}
        loading={syncPreviewLoading}
        onApply={handleApply}
        onCancel={handleCancel}
        t={t}
      />
    </div>
  );
}
