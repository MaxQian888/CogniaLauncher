'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  ToolSection,
  ToolTextArea,
  ToolOutputBlock,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

const NATO_WORDS: Record<string, string> = {
  a: 'Alfa', b: 'Bravo', c: 'Charlie', d: 'Delta', e: 'Echo', f: 'Foxtrot', g: 'Golf',
  h: 'Hotel', i: 'India', j: 'Juliett', k: 'Kilo', l: 'Lima', m: 'Mike', n: 'November',
  o: 'Oscar', p: 'Papa', q: 'Quebec', r: 'Romeo', s: 'Sierra', t: 'Tango', u: 'Uniform',
  v: 'Victor', w: 'Whiskey', x: 'X-ray', y: 'Yankee', z: 'Zulu',
  '0': 'Zero', '1': 'One', '2': 'Two', '3': 'Three', '4': 'Four',
  '5': 'Five', '6': 'Six', '7': 'Seven', '8': 'Eight', '9': 'Nine',
};

interface NatoEntry {
  char: string;
  word: string;
}

function toNatoEntries(text: string): NatoEntry[] {
  const entries: NatoEntry[] = [];
  for (const ch of text) {
    if (/\s/.test(ch)) continue;
    const word = NATO_WORDS[ch.toLowerCase()];
    entries.push({ char: ch, word: word ?? ch });
  }
  return entries;
}

export default function NatoAlphabet({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const { entries, output, error } = useMemo(() => {
    if (!input.trim()) return { entries: [] as NatoEntry[], output: '', error: null as string | null };
    if (input.length > TOOLBOX_LIMITS.converterChars) {
      return {
        entries: [] as NatoEntry[],
        output: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }
    const result = toNatoEntries(input);
    return { entries: result, output: result.map((e) => e.word).join(' '), error: null };
  }, [input, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.natoAlphabet.input')}>
          <ToolTextArea
            label={t('toolbox.tools.natoAlphabet.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.natoAlphabet.placeholder')}
            showPaste
            showClear
            rows={3}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {entries.length > 0 && (
          <ToolSection title={t('toolbox.tools.natoAlphabet.result')}>
            <div className="space-y-3">
              <ToolOutputBlock value={output} />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {entries.map((entry, idx) => (
                  <div
                    key={`${entry.char}-${idx}`}
                    className="flex items-center justify-between rounded-md border bg-muted/50 px-2 py-1 text-sm"
                  >
                    <span className="font-mono font-medium">{entry.char.toUpperCase()}</span>
                    <span className="text-muted-foreground">{entry.word}</span>
                  </div>
                ))}
              </div>
            </div>
          </ToolSection>
        )}
      </div>
    </div>
  );
}
