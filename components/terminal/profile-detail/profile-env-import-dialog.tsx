'use client';

import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, Search } from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';
import type { TerminalEnvVarSummary } from '@/types/tauri';

interface ProfileEnvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shellEnvVars: TerminalEnvVarSummary[];
  loading?: boolean;
  /** Refresh shell env vars (called once on open). */
  onRefresh?: () => Promise<unknown> | void;
  /** Reveal a sensitive env var's real value. Used for masked entries. */
  onReveal?: (key: string) => Promise<string | null>;
  /** Existing env var keys on the profile — used to flag conflicts. */
  existingKeys?: string[];
  /** User confirmed: returns the entries to write into the profile (replacing same-key entries). */
  onImport: (entries: [string, string][]) => void;
}

export function ProfileEnvImportDialog({
  open,
  onOpenChange,
  shellEnvVars,
  loading = false,
  onRefresh,
  onReveal,
  existingKeys = [],
  onImport,
}: ProfileEnvImportDialogProps) {
  const { t } = useLocale();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const existingKeySet = useMemo(() => new Set(existingKeys), [existingKeys]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelected(new Set());
      setImporting(false);
      return;
    }
    if (onRefresh) {
      void onRefresh();
    }
  }, [open, onRefresh]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return shellEnvVars;
    return shellEnvVars.filter((entry) => entry.key.toLowerCase().includes(q));
  }, [shellEnvVars, query]);

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAll = () => {
    if (filtered.every((entry) => selected.has(entry.key))) {
      setSelected((prev) => {
        const next = new Set(prev);
        filtered.forEach((entry) => next.delete(entry.key));
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        filtered.forEach((entry) => next.add(entry.key));
        return next;
      });
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const entries: [string, string][] = [];
      for (const key of selected) {
        const summary = shellEnvVars.find((entry) => entry.key === key);
        if (!summary) continue;
        let value = summary.value.displayValue;
        if (summary.value.masked && onReveal) {
          const revealed = await onReveal(key);
          if (revealed != null) value = revealed;
        }
        entries.push([key, value]);
      }
      onImport(entries);
      onOpenChange(false);
    } finally {
      setImporting(false);
    }
  };

  const allFilteredSelected = filtered.length > 0 && filtered.every((entry) => selected.has(entry.key));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>{t('terminal.importEnvDialogTitle')}</DialogTitle>
          <DialogDescription>{t('terminal.importEnvDialogDesc')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder={t('terminal.searchVariables')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <button
              type="button"
              onClick={toggleAll}
              className="hover:text-foreground transition-colors disabled:opacity-50"
              disabled={filtered.length === 0}
            >
              {allFilteredSelected ? t('terminal.deselectAll') : t('terminal.selectAll')}
            </button>
            <span>
              {t('terminal.importEnvSelectedCount', {
                count: selected.size,
                total: shellEnvVars.length,
              })}
            </span>
          </div>

          <ScrollArea className="h-[320px] rounded-md border">
            {loading ? (
              <div className="flex h-[300px] items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
                {t('terminal.noVariables')}
              </div>
            ) : (
              <div className="divide-y">
                {filtered.map((entry) => {
                  const checked = selected.has(entry.key);
                  const conflict = existingKeySet.has(entry.key);
                  return (
                    <label
                      key={entry.key}
                      className="flex items-start gap-3 px-3 py-2 cursor-pointer hover:bg-accent/40"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggle(entry.key)}
                        className="mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-mono font-medium truncate">{entry.key}</span>
                          {entry.value.masked && (
                            <Badge variant="outline" className="h-4 px-1 text-[10px]">
                              {t('terminal.masked')}
                            </Badge>
                          )}
                          {conflict && (
                            <Badge variant="outline" className="h-4 px-1 text-[10px] border-amber-500/50 text-amber-600">
                              {t('terminal.importEnvOverwrite')}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground font-mono truncate">
                          {entry.value.displayValue || '—'}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={importing}>
            {t('terminal.cancel')}
          </Button>
          <Button
            onClick={() => void handleImport()}
            disabled={importing || selected.size === 0}
          >
            {importing && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
            {t('terminal.importEnvConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
