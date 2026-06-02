import type { SyncSource, SyncPreview } from '@/types/terminal';

export interface SyncPanelProps {
  sources: SyncSource[];
  syncPreview: SyncPreview | null;
  syncPreviewLoading: boolean;
  onListSources: () => Promise<unknown> | void;
  onPreviewImport: (sourceId: string) => Promise<SyncPreview | undefined> | void;
  onApplyImport: (sourceId: string, selections: string[]) => Promise<number> | void;
  onExport: (sourceId: string) => Promise<unknown> | void;
  onClearPreview: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export interface ImportPreviewDialogProps {
  open: boolean;
  preview: SyncPreview | null;
  loading: boolean;
  onApply: (selections: string[]) => void;
  onCancel: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}
