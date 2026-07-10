'use client';

import { useCallback, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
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

const ROMAN_TABLE: [string, number][] = [
  ['M', 1000],
  ['CM', 900],
  ['D', 500],
  ['CD', 400],
  ['C', 100],
  ['XC', 90],
  ['L', 50],
  ['XL', 40],
  ['X', 10],
  ['IX', 9],
  ['V', 5],
  ['IV', 4],
  ['I', 1],
];

const ROMAN_REGEX = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

const MIN_VALUE = 1;
const MAX_VALUE = 3999;

function toRoman(num: number): string {
  let remaining = num;
  let result = '';
  for (const [symbol, value] of ROMAN_TABLE) {
    while (remaining >= value) {
      result += symbol;
      remaining -= value;
    }
  }
  return result;
}

function fromRoman(roman: string): number | null {
  if (!roman || !ROMAN_REGEX.test(roman)) return null;
  let total = 0;
  let i = 0;
  while (i < roman.length) {
    const pair = roman.slice(i, i + 2);
    const pairEntry = ROMAN_TABLE.find(([symbol]) => symbol === pair);
    if (pairEntry) {
      total += pairEntry[1];
      i += 2;
      continue;
    }
    const single = roman[i];
    const singleEntry = ROMAN_TABLE.find(([symbol]) => symbol === single);
    if (!singleEntry) return null;
    total += singleEntry[1];
    i += 1;
  }
  return total;
}

type Direction = 'toRoman' | 'toNumber';

function detectDirection(trimmed: string): Direction | null {
  if (/^\d+$/.test(trimmed)) return 'toRoman';
  if (/^[A-Za-z]+$/.test(trimmed)) return 'toNumber';
  return null;
}

interface ConversionState {
  output: string | null;
  error: string | null;
  direction: Direction | null;
}

export default function RomanNumeralConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const { output, error, direction }: ConversionState = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) return { output: null, error: null, direction: null };
    if (trimmed.length > TOOLBOX_LIMITS.converterChars) {
      return {
        output: null,
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
        direction: null,
      };
    }

    const dir = detectDirection(trimmed);
    if (dir === 'toRoman') {
      const num = Number(trimmed);
      if (!Number.isInteger(num) || num < MIN_VALUE || num > MAX_VALUE) {
        return {
          output: null,
          error: t('toolbox.tools.romanNumeralConverter.outOfRange', { min: MIN_VALUE, max: MAX_VALUE }),
          direction: dir,
        };
      }
      return { output: toRoman(num), error: null, direction: dir };
    }
    if (dir === 'toNumber') {
      const num = fromRoman(trimmed.toUpperCase());
      if (num === null) {
        return { output: null, error: t('toolbox.tools.romanNumeralConverter.invalidRoman'), direction: dir };
      }
      return { output: String(num), error: null, direction: dir };
    }
    return { output: null, error: t('toolbox.tools.romanNumeralConverter.invalidInput'), direction: null };
  }, [input, t]);

  const getOutput = useCallback(() => output ?? '', [output]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={t('toolbox.tools.romanNumeralConverter.input')}
          headerRight={
            direction && (
              <Badge variant="secondary">
                {t(
                  direction === 'toRoman'
                    ? 'toolbox.tools.romanNumeralConverter.directionToRoman'
                    : 'toolbox.tools.romanNumeralConverter.directionToNumber',
                )}
              </Badge>
            )
          }
        >
          <ToolTextArea
            label={t('toolbox.tools.romanNumeralConverter.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.romanNumeralConverter.placeholder')}
            showPaste
            showClear
            rows={2}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {output !== null && (
          <ToolSection title={t('toolbox.tools.romanNumeralConverter.result')}>
            <ToolOutputBlock value={output} />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
