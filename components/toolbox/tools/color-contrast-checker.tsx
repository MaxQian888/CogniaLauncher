'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  ToolSection,
  ToolActionRow,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { ToolCopyField } from '@/components/toolbox/tool-copy-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ArrowLeftRight } from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { cn } from '@/lib/utils';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  WCAG contrast math                                                         */
/* -------------------------------------------------------------------------- */

function parseHex(value: string): [number, number, number] | null {
  const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(value.trim());
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((char) => char + char)
      .join('');
  }
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

function normalizeHex(value: string): string {
  const rgb = parseHex(value);
  if (!rgb) return '#000000';
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function channelLuminance(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

function contrastRatio(fg: [number, number, number], bg: [number, number, number]): number {
  const lighter = Math.max(relativeLuminance(fg), relativeLuminance(bg));
  const darker = Math.min(relativeLuminance(fg), relativeLuminance(bg));
  return (lighter + 0.05) / (darker + 0.05);
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function ColorContrastChecker({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [foreground, setForeground] = useState('#1f2937');
  const [background, setBackground] = useState('#ffffff');

  const fgRgb = useMemo(() => parseHex(foreground), [foreground]);
  const bgRgb = useMemo(() => parseHex(background), [background]);
  const ratio = useMemo(
    () => (fgRgb && bgRgb ? contrastRatio(fgRgb, bgRgb) : null),
    [fgRgb, bgRgb],
  );
  const ratioText = ratio !== null ? ratio.toFixed(2) : '';

  const getOutput = useCallback(() => ratioText, [ratioText]);
  useToolIO({ onInject: setForeground, getOutput });

  const handleSwap = useCallback(() => {
    setForeground(background);
    setBackground(foreground);
  }, [background, foreground]);

  const verdicts = useMemo(() => {
    if (ratio === null) return null;
    return {
      normal: { AA: ratio >= 4.5, AAA: ratio >= 7 },
      large: { AA: ratio >= 3, AAA: ratio >= 4.5 },
    };
  }, [ratio]);

  const renderPicker = (
    id: string,
    label: string,
    value: string,
    onChange: (next: string) => void,
    valid: boolean,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={valid ? normalizeHex(value) : '#000000'}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-10 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
        />
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="font-mono text-sm"
        />
      </div>
    </div>
  );

  const renderVerdict = (label: string, level: 'AA' | 'AAA', pass: boolean) => (
    <div className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2">
      <span className="text-xs text-muted-foreground">
        {label} · {level}
      </span>
      <Badge
        variant="secondary"
        className={cn(
          pass
            ? 'bg-green-500/10 text-green-600 dark:text-green-400'
            : 'bg-red-500/10 text-red-600 dark:text-red-400',
        )}
      >
        {pass ? t('toolbox.tools.colorContrastChecker.pass') : t('toolbox.tools.colorContrastChecker.fail')}
      </Badge>
    </div>
  );

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={t('toolbox.tools.colorContrastChecker.name')}
          description={t('toolbox.tools.colorContrastChecker.desc')}
        >
          <div className="grid gap-4 md:grid-cols-2">
            {renderPicker(
              'contrast-fg',
              t('toolbox.tools.colorContrastChecker.foreground'),
              foreground,
              setForeground,
              fgRgb !== null,
            )}
            {renderPicker(
              'contrast-bg',
              t('toolbox.tools.colorContrastChecker.background'),
              background,
              setBackground,
              bgRgb !== null,
            )}
          </div>
          <ToolActionRow className="mt-3">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleSwap}>
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {t('toolbox.tools.colorContrastChecker.swap')}
            </Button>
          </ToolActionRow>
        </ToolSection>

        {(!fgRgb || !bgRgb) && (
          <ToolValidationMessage message={t('toolbox.tools.colorContrastChecker.invalidColor')} />
        )}

        {ratio !== null && verdicts && (
          <ToolSection title={t('toolbox.tools.colorContrastChecker.ratio')}>
            <div className="space-y-3">
              <ToolCopyField value={ratioText} label={t('toolbox.tools.colorContrastChecker.ratio')} />

              <div className="grid gap-2 sm:grid-cols-2">
                {renderVerdict(t('toolbox.tools.colorContrastChecker.normalText'), 'AA', verdicts.normal.AA)}
                {renderVerdict(t('toolbox.tools.colorContrastChecker.normalText'), 'AAA', verdicts.normal.AAA)}
                {renderVerdict(t('toolbox.tools.colorContrastChecker.largeText'), 'AA', verdicts.large.AA)}
                {renderVerdict(t('toolbox.tools.colorContrastChecker.largeText'), 'AAA', verdicts.large.AAA)}
              </div>

              <div
                className="rounded-md border p-6 text-center text-lg font-medium"
                style={{ backgroundColor: normalizeHex(background), color: normalizeHex(foreground) }}
                aria-label={t('toolbox.tools.colorContrastChecker.preview')}
              >
                {t('toolbox.tools.colorContrastChecker.previewText')}
              </div>
            </div>
          </ToolSection>
        )}
      </div>
    </div>
  );
}
