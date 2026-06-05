'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ArrowLeftRight, Check, Copy, FolderOpen, History, Trash2 } from 'lucide-react';
import { useCopyToClipboard } from '@/hooks/shared/use-clipboard';
import { useWslPathConverter } from '@/hooks/wsl/use-wsl-path-converter';
import { useLocale } from '@/components/providers/locale-provider';
import { useMemo, useCallback } from 'react';

export interface WslPathConverterCardProps {
  convertPath: (path: string, distro?: string, toWindows?: boolean) => Promise<string>;
  distro?: string;
  className?: string;
}

export function WslPathConverterCard({ convertPath, distro, className }: WslPathConverterCardProps) {
  const { t } = useLocale();
  const converter = useWslPathConverter({ convertPath, distro });
  const { copied, copy } = useCopyToClipboard();

  const directionLabel = useMemo(
    () =>
      converter.direction === 'win-to-wsl'
        ? t('wsl.pathConverter.directionWinToWsl')
        : t('wsl.pathConverter.directionWslToWin'),
    [converter.direction, t],
  );

  const sourceLabel = converter.direction === 'win-to-wsl'
    ? t('wsl.pathConverter.windowsLabel')
    : t('wsl.pathConverter.wslLabel');
  const targetLabel = converter.direction === 'win-to-wsl'
    ? t('wsl.pathConverter.wslLabel')
    : t('wsl.pathConverter.windowsLabel');
  const sourcePlaceholder = converter.direction === 'win-to-wsl'
    ? t('wsl.pathConverter.windowsPlaceholder')
    : t('wsl.pathConverter.wslPlaceholder');
  const targetPlaceholder = converter.direction === 'win-to-wsl'
    ? t('wsl.pathConverter.wslPlaceholder')
    : t('wsl.pathConverter.windowsPlaceholder');

  const handleCopy = useCallback(() => {
    if (!converter.output) return;
    void copy(converter.output);
  }, [converter.output, copy]);

  return (
    <Card className={className} data-testid="wsl-path-converter-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <FolderOpen className="h-4 w-4 text-muted-foreground" aria-hidden />
          {t('wsl.pathConverter.title')}
        </CardTitle>
        <CardDescription>{t('wsl.pathConverter.desc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="font-normal" data-testid="wsl-path-converter-direction-badge">
            {directionLabel}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
            onClick={converter.toggleDirection}
            aria-label={t('wsl.pathConverter.toggleDirection')}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden />
            {t('wsl.pathConverter.toggleDirection')}
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="wsl-path-converter-source" className="text-xs">{sourceLabel}</Label>
            <Input
              id="wsl-path-converter-source"
              value={converter.input}
              placeholder={sourcePlaceholder}
              onChange={(event) => converter.setInput(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              data-testid="wsl-path-converter-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wsl-path-converter-target" className="text-xs">{targetLabel}</Label>
            <div className="flex items-center gap-1.5">
              <Input
                id="wsl-path-converter-target"
                readOnly
                value={converter.output}
                placeholder={targetPlaceholder}
                aria-busy={converter.status === 'converting'}
                data-testid="wsl-path-converter-output"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={handleCopy}
                disabled={!converter.output}
                aria-label={copied ? t('wsl.pathConverter.copied') : t('wsl.pathConverter.copy')}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                )}
              </Button>
            </div>
          </div>
        </div>

        {converter.status === 'error' && converter.error && (
          <Alert variant="destructive">
            <AlertDescription>
              {t('wsl.pathConverter.errorPrefix')} {converter.error}
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <History className="h-3.5 w-3.5" aria-hidden />
              {t('wsl.pathConverter.history')}
            </p>
            {converter.history.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-xs text-muted-foreground"
                onClick={converter.clearHistory}
                data-testid="wsl-path-converter-clear-history"
              >
                <Trash2 className="h-3 w-3" aria-hidden />
                {t('wsl.pathConverter.clearHistory')}
              </Button>
            )}
          </div>
          {converter.history.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('wsl.pathConverter.noHistory')}</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5" data-testid="wsl-path-converter-history-list">
              {converter.history.map((entry) => (
                <li key={`${entry.direction}-${entry.input}-${entry.at}`}>
                  <button
                    type="button"
                    onClick={() => converter.applyHistoryEntry(entry)}
                    className="inline-flex max-w-[18rem] items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs hover:bg-accent"
                    title={`${entry.input} → ${entry.output}`}
                  >
                    <span className="text-muted-foreground">{entry.direction === 'win-to-wsl' ? '→' : '←'}</span>
                    <span className="truncate font-mono">{entry.input}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
