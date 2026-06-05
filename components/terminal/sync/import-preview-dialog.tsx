'use client';

import { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Plus, RefreshCw, TriangleAlert } from 'lucide-react';
import type { SyncPreviewEntry } from '@/types/terminal';
import type { ImportPreviewDialogProps } from './types';

/** Selection key for a preview entry: guid when present, else name. */
function entryKey(entry: SyncPreviewEntry): string {
  return entry.guid ?? entry.name;
}

export function ImportPreviewDialog({
  open,
  preview,
  loading,
  onApply,
  onCancel,
  t,
}: ImportPreviewDialogProps) {
  const addable = useMemo(
    () => [...(preview?.toAdd ?? []), ...(preview?.toUpdate ?? [])],
    [preview],
  );
  const conflicts = useMemo(() => preview?.conflicts ?? [], [preview]);

  // Default-select all add/update entries, re-deriving when a new preview
  // arrives. Adjust-during-render (guarded by the previous value) instead of
  // a synchronous setState inside an effect.
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(addable.map(entryKey)),
  );
  const [lastAddable, setLastAddable] = useState(addable);
  if (addable !== lastAddable) {
    setLastAddable(addable);
    setSelected(new Set(addable.map(entryKey)));
  }

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allKeys = useMemo(
    () => [...addable, ...conflicts].map(entryKey),
    [addable, conflicts],
  );
  const allSelected = allKeys.length > 0 && allKeys.every((k) => selected.has(k));

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(allKeys));
  };

  const hasChanges = addable.length > 0 || conflicts.length > 0;

  const renderRow = (entry: SyncPreviewEntry, icon: React.ReactNode) => {
    const key = entryKey(entry);
    return (
      <label
        key={`${entry.source}-${key}`}
        className="flex items-start gap-2.5 rounded-md border px-3 py-2 text-sm"
        data-testid={`sync-entry-${key}`}
      >
        <Checkbox
          checked={selected.has(key)}
          onCheckedChange={() => toggle(key)}
          className="mt-0.5"
        />
        <span className="mt-0.5 shrink-0 text-muted-foreground">{icon}</span>
        <span className="min-w-0">
          <span className="font-medium">{entry.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{entry.summary}</span>
        </span>
      </label>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onCancel(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('terminal.syncPreviewTitle')}</DialogTitle>
          <DialogDescription>{t('terminal.syncConflictHint')}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          </div>
        ) : !hasChanges ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t('terminal.syncNoChanges')}
          </p>
        ) : (
          <div className="max-h-[50vh] space-y-3 overflow-auto pr-1">
            <div className="flex items-center justify-between">
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={toggleAll}>
                {t('terminal.syncSelectAll')}
              </Button>
            </div>
            {(preview?.toAdd?.length ?? 0) > 0 && (
              <section className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  {t('terminal.syncToAdd')}
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                    {preview?.toAdd.length}
                  </Badge>
                </div>
                {preview?.toAdd.map((e) => renderRow(e, <Plus className="h-3.5 w-3.5" />))}
              </section>
            )}
            {(preview?.toUpdate?.length ?? 0) > 0 && (
              <section className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  {t('terminal.syncToUpdate')}
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                    {preview?.toUpdate.length}
                  </Badge>
                </div>
                {preview?.toUpdate.map((e) => renderRow(e, <RefreshCw className="h-3.5 w-3.5" />))}
              </section>
            )}
            {conflicts.length > 0 && (
              <section className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-500">
                  {t('terminal.syncConflicts')}
                  <Badge variant="outline" className="h-4 px-1 text-[10px]">
                    {conflicts.length}
                  </Badge>
                </div>
                {conflicts.map((e) =>
                  renderRow(e, <TriangleAlert className="h-3.5 w-3.5 text-amber-500" />),
                )}
              </section>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t('terminal.syncCancel')}
          </Button>
          <Button
            onClick={() => onApply([...selected])}
            disabled={loading || selected.size === 0}
          >
            {t('terminal.syncApply')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
