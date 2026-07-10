'use client';

import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ToolSection,
  ToolTextArea,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { ArrowDownUp } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

type Target = 'json' | 'javascript' | 'html' | 'url' | 'cstyle';
type Direction = 'escape' | 'unescape';

const DEFAULT_PREFERENCES = {
  target: 'json' as Target,
  direction: 'escape' as Direction,
} as const;

function escapeBackslash(text: string, quotes: 'none' | 'double' | 'both'): string {
  let result = text.replace(/\\/g, '\\\\');
  result = result
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/\f/g, '\\f')
    .replace(/\v/g, '\\v')
    .replace(/\0/g, '\\0')
    .replace(/\b/g, '\\b');
  if (quotes === 'double' || quotes === 'both') result = result.replace(/"/g, '\\"');
  if (quotes === 'both') result = result.replace(/'/g, "\\'");
  return result;
}

function unescapeBackslash(text: string): string {
  return text.replace(
    /\\(x[0-9a-fA-F]{2}|u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|[\s\S])/g,
    (_match, seq: string) => {
      if (seq[0] === 'x') return String.fromCharCode(parseInt(seq.slice(1), 16));
      if (seq[0] === 'u') {
        return seq[1] === '{'
          ? String.fromCodePoint(parseInt(seq.slice(2, -1), 16))
          : String.fromCharCode(parseInt(seq.slice(1), 16));
      }
      const map: Record<string, string> = {
        n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0', '\\': '\\', "'": "'", '"': '"',
      };
      return map[seq] ?? seq;
    },
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeHtml(text: string): string {
  const textarea = document.createElement('textarea');
  textarea.innerHTML = text;
  return textarea.value;
}

function parseJsonString(text: string): string {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'string') throw new Error('not-a-string');
  return parsed;
}

function transform(text: string, target: Target, direction: Direction): { output?: string; error?: string } {
  try {
    if (target === 'json') {
      return { output: direction === 'escape' ? JSON.stringify(text) : parseJsonString(text) };
    }
    if (target === 'javascript') {
      return { output: direction === 'escape' ? escapeBackslash(text, 'both') : unescapeBackslash(text) };
    }
    if (target === 'cstyle') {
      return { output: direction === 'escape' ? escapeBackslash(text, 'double') : unescapeBackslash(text) };
    }
    if (target === 'html') {
      return { output: direction === 'escape' ? escapeHtml(text) : unescapeHtml(text) };
    }
    return { output: direction === 'escape' ? encodeURIComponent(text) : decodeURIComponent(text) };
  } catch {
    return { error: 'invalidInput' };
  }
}

export default function StringEscape({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('string-escape', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');

  const target = preferences.target as Target;
  const direction = preferences.direction as Direction;

  const { output, error } = useMemo(() => {
    if (!input) return { output: '', error: undefined as string | undefined };
    if (input.length > TOOLBOX_LIMITS.converterChars) {
      return {
        output: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }
    const result = transform(input, target, direction);
    return {
      output: result.output ?? '',
      error: result.error ? t(`toolbox.tools.stringEscape.${result.error}`) : undefined,
    };
  }, [input, target, direction, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  const handleSwap = useCallback(() => {
    setPreferences({ direction: direction === 'escape' ? 'unescape' : 'escape' });
    setInput(output);
  }, [direction, output, setPreferences]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.stringEscape.input')}>
          <ToolTextArea
            label={t('toolbox.tools.stringEscape.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.stringEscape.placeholder')}
            showPaste
            showClear
            rows={6}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        <ToolOptionGroup>
          <div className="space-y-1">
            <Label className="text-xs">{t('toolbox.tools.stringEscape.target')}</Label>
            <Select value={target} onValueChange={(value) => setPreferences({ target: value })}>
              <SelectTrigger className="w-44 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="json">{t('toolbox.tools.stringEscape.targetJson')}</SelectItem>
                <SelectItem value="javascript">{t('toolbox.tools.stringEscape.targetJavascript')}</SelectItem>
                <SelectItem value="html">{t('toolbox.tools.stringEscape.targetHtml')}</SelectItem>
                <SelectItem value="url">{t('toolbox.tools.stringEscape.targetUrl')}</SelectItem>
                <SelectItem value="cstyle">{t('toolbox.tools.stringEscape.targetCstyle')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={direction === 'escape' ? 'default' : 'outline'}
              onClick={() => setPreferences({ direction: 'escape' })}
            >
              {t('toolbox.tools.stringEscape.directionEscape')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={direction === 'unescape' ? 'default' : 'outline'}
              onClick={() => setPreferences({ direction: 'unescape' })}
            >
              {t('toolbox.tools.stringEscape.directionUnescape')}
            </Button>
          </div>

          <Button onClick={handleSwap} variant="outline" size="sm" className="gap-1.5" disabled={!output}>
            <ArrowDownUp className="h-3.5 w-3.5" />
            {t('toolbox.tools.stringEscape.swap')}
          </Button>
        </ToolOptionGroup>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection title={t('toolbox.tools.stringEscape.output')}>
          <ToolTextArea
            label={t('toolbox.tools.stringEscape.output')}
            value={output}
            readOnly
            rows={6}
          />
        </ToolSection>
      </div>
    </div>
  );
}
