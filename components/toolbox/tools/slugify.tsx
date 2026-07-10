'use client';

import { useCallback, useMemo, useState } from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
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
  ToolOptionGroup,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

interface SlugifyOptions {
  separator: string;
  lowercase: boolean;
  stripDiacritics: boolean;
}

// Unicode combining diacritical marks block (U+0300-U+036F), produced by
// String.prototype.normalize('NFKD') decomposing accented letters.
const COMBINING_MARKS_PATTERN = /[\u0300-\u036f]/g;

function escapeForRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function slugify(input: string, options: SlugifyOptions): string {
  let value = input;
  if (options.stripDiacritics) {
    value = value.normalize('NFKD').replace(COMBINING_MARKS_PATTERN, '');
  }
  if (options.lowercase) {
    value = value.toLowerCase();
  }
  const nonWordPattern = options.stripDiacritics ? /[^a-zA-Z0-9]+/g : /[^\p{L}\p{N}]+/gu;
  value = value.replace(nonWordPattern, options.separator);

  const escapedSep = escapeForRegExp(options.separator);
  const trimPattern = new RegExp(`^(?:${escapedSep})+|(?:${escapedSep})+$`, 'g');
  return value.replace(trimPattern, '');
}

const DEFAULT_PREFERENCES = {
  separator: '-',
  lowercase: true,
  stripDiacritics: true,
} as const;

export default function Slugify({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('slugify', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');

  const output = useMemo(() => {
    if (!input.trim()) return '';
    return slugify(input, {
      separator: preferences.separator,
      lowercase: preferences.lowercase,
      stripDiacritics: preferences.stripDiacritics,
    });
  }, [input, preferences.separator, preferences.lowercase, preferences.stripDiacritics]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.slugify.input')}>
          <ToolTextArea
            label={t('toolbox.tools.slugify.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.slugify.placeholder')}
            showPaste
            showClear
            rows={4}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        <ToolOptionGroup>
          <div className="flex items-center gap-2">
            <Label htmlFor="slugify-separator" className="text-sm">
              {t('toolbox.tools.slugify.separator')}
            </Label>
            <Select
              value={preferences.separator}
              onValueChange={(value) => setPreferences({ separator: value })}
            >
              <SelectTrigger id="slugify-separator" className="w-20 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="-">-</SelectItem>
                <SelectItem value="_">_</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="slugify-lowercase"
              checked={preferences.lowercase}
              onCheckedChange={(checked) => setPreferences({ lowercase: checked })}
            />
            <Label htmlFor="slugify-lowercase" className="text-sm">
              {t('toolbox.tools.slugify.lowercase')}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="slugify-strict-ascii"
              checked={preferences.stripDiacritics}
              onCheckedChange={(checked) => setPreferences({ stripDiacritics: checked })}
            />
            <Label htmlFor="slugify-strict-ascii" className="text-sm">
              {t('toolbox.tools.slugify.strictAscii')}
            </Label>
          </div>
        </ToolOptionGroup>

        {input.trim() && (
          <ToolSection title={t('toolbox.tools.slugify.output')}>
            <ToolTextArea
              label={t('toolbox.tools.slugify.output')}
              value={output}
              readOnly
              rows={2}
            />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
