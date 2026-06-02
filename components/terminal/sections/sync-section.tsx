'use client';

import { SyncPanel } from '@/components/terminal/sync/sync-panel';
import type { UseTerminalReturn } from '@/hooks/terminal/use-terminal';

interface SyncSectionProps {
  terminal: UseTerminalReturn;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export function SyncSection({ terminal, t }: SyncSectionProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('terminal.sectionSync')}</h2>
        <p className="text-sm text-muted-foreground">{t('terminal.sectionSyncDesc')}</p>
      </div>
      <SyncPanel
        sources={terminal.syncSources}
        syncPreview={terminal.syncPreview}
        syncPreviewLoading={terminal.syncPreviewLoading}
        onListSources={terminal.listSyncSources}
        onPreviewImport={terminal.previewImport}
        onApplyImport={terminal.applyImport}
        onExport={(sourceId) => terminal.exportToSource(sourceId, [])}
        onClearPreview={terminal.clearSyncPreview}
        t={t}
      />
    </div>
  );
}
