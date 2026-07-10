'use client';

import { useCallback, useMemo, useState } from 'react';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ToolSection,
  ToolTextArea,
  ToolOutputBlock,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

/* ---------------------------------------------------------------------------
 * Preferences
 * --------------------------------------------------------------------------- */

const DEFAULT_PREFERENCES = {
  quote: 'double' as 'double' | 'single',
} as const;

/* ---------------------------------------------------------------------------
 * Encoding
 * --------------------------------------------------------------------------- */

function percentEncodeForCss(text: string): string {
  return text
    .replace(/%/g, '%25')
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/&/g, '%26');
}

function buildSvgCss(svgRaw: string, quote: 'double' | 'single'): { css: string; dataUri: string } {
  const quoteChar = quote === 'double' ? '"' : "'";

  let cleaned = svgRaw.trim().replace(/>\s+</g, '><').replace(/\s+/g, ' ');
  // Ensure the outer wrapping quote never appears literally inside the URI.
  cleaned = quote === 'double' ? cleaned.split('"').join("'") : cleaned.split("'").join('"');

  const encoded = percentEncodeForCss(cleaned);
  const dataUri = `data:image/svg+xml,${encoded}`;
  const css = `background-image: url(${quoteChar}${dataUri}${quoteChar});`;
  return { css, dataUri };
}

/* ---------------------------------------------------------------------------
 * Component
 * --------------------------------------------------------------------------- */

export default function SvgToCss({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('svg-to-css', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  const quote = preferences.quote as 'double' | 'single';

  const { css, dataUri, error } = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) return { css: '', dataUri: '', error: null as string | null };
    if (trimmed.length > TOOLBOX_LIMITS.converterChars) {
      return {
        css: '',
        dataUri: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }
    if (!/<svg[\s>]/i.test(trimmed)) {
      return { css: '', dataUri: '', error: t('toolbox.tools.svgToCss.invalidSvg') };
    }
    const result = buildSvgCss(trimmed, quote);
    return { css: result.css, dataUri: result.dataUri, error: null };
  }, [input, quote, t]);

  const getOutput = useCallback(() => css, [css]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.svgToCss.input')}>
          <ToolTextArea
            label={t('toolbox.tools.svgToCss.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.svgToCss.placeholder')}
            showPaste
            showClear
            rows={8}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        <ToolOptionGroup>
          <div className="flex items-center gap-2">
            <Label htmlFor="svg-to-css-quote" className="text-xs whitespace-nowrap">
              {t('toolbox.tools.svgToCss.quoteStyle')}
            </Label>
            <Select
              value={preferences.quote}
              onValueChange={(value) => setPreferences({ quote: value as 'double' | 'single' })}
            >
              <SelectTrigger id="svg-to-css-quote" className="w-32 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="double">{t('toolbox.tools.svgToCss.quoteDouble')}</SelectItem>
                <SelectItem value="single">{t('toolbox.tools.svgToCss.quoteSingle')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </ToolOptionGroup>

        {error && <ToolValidationMessage message={error} />}

        {css && (
          <>
            <ToolSection title={t('toolbox.tools.svgToCss.cssOutput')}>
              <ToolOutputBlock value={css} breakAll />
            </ToolSection>
            <ToolSection title={t('toolbox.tools.svgToCss.dataUriOutput')}>
              <ToolOutputBlock value={dataUri} breakAll />
            </ToolSection>
            <ToolSection title={t('toolbox.tools.svgToCss.preview')}>
              <div
                className="h-24 w-24 rounded-md border bg-repeat"
                style={{ backgroundImage: `url("${dataUri}")` }}
              />
            </ToolSection>
          </>
        )}
      </div>
    </div>
  );
}
