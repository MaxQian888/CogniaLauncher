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
  language: 'english' as 'english' | 'chinese',
  style: 'cardinal' as 'cardinal' | 'ordinal',
} as const;

/* ---------------------------------------------------------------------------
 * English spelling
 * --------------------------------------------------------------------------- */

const ONES_EN = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS_EN = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES_EN = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion'];

const ORDINAL_MAP_EN: Record<string, string> = {
  zero: 'zeroth', one: 'first', two: 'second', three: 'third', four: 'fourth', five: 'fifth',
  six: 'sixth', seven: 'seventh', eight: 'eighth', nine: 'ninth', ten: 'tenth',
  eleven: 'eleventh', twelve: 'twelfth', thirteen: 'thirteenth', fourteen: 'fourteenth',
  fifteen: 'fifteenth', sixteen: 'sixteenth', seventeen: 'seventeenth', eighteen: 'eighteenth',
  nineteen: 'nineteenth', twenty: 'twentieth', thirty: 'thirtieth', forty: 'fortieth',
  fifty: 'fiftieth', sixty: 'sixtieth', seventy: 'seventieth', eighty: 'eightieth', ninety: 'ninetieth',
  hundred: 'hundredth', thousand: 'thousandth', million: 'millionth', billion: 'billionth',
  trillion: 'trillionth', quadrillion: 'quadrillionth', quintillion: 'quintillionth',
};

function threeDigitsToWordsEn(group: string): string {
  const n = Number(group);
  if (n === 0) return '';
  const words: string[] = [];
  const hundreds = Math.floor(n / 100);
  const remainder = n % 100;
  if (hundreds > 0) words.push(`${ONES_EN[hundreds]} hundred`);
  if (remainder > 0) {
    if (remainder < 20) {
      words.push(ONES_EN[remainder]);
    } else {
      const tens = Math.floor(remainder / 10);
      const ones = remainder % 10;
      words.push(ones > 0 ? `${TENS_EN[tens]}-${ONES_EN[ones]}` : TENS_EN[tens]);
    }
  }
  return words.join(' ');
}

function integerToWordsEn(digits: string): string {
  if (digits === '0') return 'zero';
  const groups: string[] = [];
  let remaining = digits;
  while (remaining.length > 0) {
    groups.unshift(remaining.slice(-3));
    remaining = remaining.slice(0, -3);
  }
  if (groups.length > SCALES_EN.length) throw new Error('too large');

  const parts: string[] = [];
  groups.forEach((group, idx) => {
    const scaleIndex = groups.length - 1 - idx;
    const groupNum = Number(group);
    if (groupNum === 0) return;
    const words = threeDigitsToWordsEn(group);
    parts.push(scaleIndex > 0 ? `${words} ${SCALES_EN[scaleIndex]}` : words);
  });
  return parts.length > 0 ? parts.join(' ') : 'zero';
}

function toOrdinalWordsEn(cardinal: string): string {
  const words = cardinal.split(' ');
  const lastIdx = words.length - 1;
  const lastWord = words[lastIdx];
  if (lastWord.includes('-')) {
    const [a, b] = lastWord.split('-');
    words[lastIdx] = `${a}-${ORDINAL_MAP_EN[b] ?? b}`;
  } else {
    words[lastIdx] = ORDINAL_MAP_EN[lastWord] ?? lastWord;
  }
  return words.join(' ');
}

function numberToWordsEn(sign: string, intDigits: string, decDigits: string | undefined, style: 'cardinal' | 'ordinal'): string {
  let words = integerToWordsEn(intDigits);
  if (decDigits) {
    const decWords = Array.from(decDigits, (d) => ONES_EN[Number(d)]).join(' ');
    words = `${words} point ${decWords}`;
  } else if (style === 'ordinal') {
    words = toOrdinalWordsEn(words);
  }
  return sign ? `negative ${words}` : words;
}

/* ---------------------------------------------------------------------------
 * Chinese spelling
 * --------------------------------------------------------------------------- */

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const CN_UNITS_SMALL = ['', '十', '百', '千'];
const CN_UNITS_BIG = ['', '万', '亿', '兆', '京', '垓'];

function convertGroupCn(group: string): string {
  let out = '';
  let sawZero = false;
  const n = group.length;
  for (let i = 0; i < n; i += 1) {
    const digit = Number(group[i]);
    const pos = n - 1 - i;
    if (digit === 0) {
      sawZero = true;
      continue;
    }
    if (sawZero && out !== '') out += CN_DIGITS[0];
    sawZero = false;
    out += CN_DIGITS[digit];
    if (pos > 0) out += CN_UNITS_SMALL[pos];
  }
  return out;
}

function integerToWordsCn(digitsRaw: string): string {
  const trimmed = digitsRaw.replace(/^0+(?=\d)/, '');
  if (trimmed === '0') return '零';

  const groups: string[] = [];
  let remaining = trimmed;
  while (remaining.length > 0) {
    groups.unshift(remaining.slice(-4));
    remaining = remaining.slice(0, -4);
  }
  if (groups.length > CN_UNITS_BIG.length) throw new Error('too large');

  let result = '';
  let pendingZero = false;
  groups.forEach((rawGroup, idx) => {
    const bigUnitIndex = groups.length - 1 - idx;
    const padded = idx === 0 ? rawGroup : rawGroup.padStart(4, '0');
    const groupValue = Number(padded);
    if (groupValue === 0) {
      if (result !== '') pendingZero = true;
      return;
    }
    const hasLeadingGap = idx > 0 && padded.charAt(0) === '0';
    if ((pendingZero || hasLeadingGap) && result !== '') {
      result += CN_DIGITS[0];
    }
    result += convertGroupCn(padded);
    if (bigUnitIndex > 0) result += CN_UNITS_BIG[bigUnitIndex];
    pendingZero = false;
  });
  return result;
}

function numberToWordsCn(sign: string, intDigits: string, decDigits: string | undefined): string {
  let words = integerToWordsCn(intDigits);
  if (decDigits) {
    const decWords = Array.from(decDigits, (d) => CN_DIGITS[Number(d)]).join('');
    words = `${words}点${decWords}`;
  }
  return sign ? `负${words}` : words;
}

/* ---------------------------------------------------------------------------
 * Component
 * --------------------------------------------------------------------------- */

export default function NumberToWords({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('number-to-words', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  const language = preferences.language as 'english' | 'chinese';
  const style = preferences.style as 'cardinal' | 'ordinal';

  const { output, error } = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) return { output: '', error: null as string | null };
    if (trimmed.length > TOOLBOX_LIMITS.converterChars) {
      return {
        output: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }

    const match = trimmed.match(/^(-)?(\d+)(?:\.(\d+))?$/);
    if (!match) {
      return { output: '', error: t('toolbox.tools.numberToWords.invalidNumber') };
    }
    const [, sign, intDigits, decDigits] = match;

    try {
      const words =
        language === 'chinese'
          ? numberToWordsCn(sign ?? '', intDigits, decDigits)
          : numberToWordsEn(sign ?? '', intDigits, decDigits, style);
      return { output: words, error: null };
    } catch {
      return { output: '', error: t('toolbox.tools.numberToWords.tooLarge') };
    }
  }, [input, language, style, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.numberToWords.input')}>
          <ToolTextArea
            label={t('toolbox.tools.numberToWords.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.numberToWords.placeholder')}
            showPaste
            showClear
            rows={2}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        <ToolOptionGroup>
          <div className="flex items-center gap-2">
            <Label htmlFor="number-to-words-language" className="text-xs whitespace-nowrap">
              {t('toolbox.tools.numberToWords.language')}
            </Label>
            <Select
              value={preferences.language}
              onValueChange={(value) => setPreferences({ language: value as 'english' | 'chinese' })}
            >
              <SelectTrigger id="number-to-words-language" className="w-32 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="english">{t('toolbox.tools.numberToWords.languageEnglish')}</SelectItem>
                <SelectItem value="chinese">{t('toolbox.tools.numberToWords.languageChinese')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {preferences.language === 'english' && (
            <div className="flex items-center gap-2">
              <Label htmlFor="number-to-words-style" className="text-xs whitespace-nowrap">
                {t('toolbox.tools.numberToWords.style')}
              </Label>
              <Select
                value={preferences.style}
                onValueChange={(value) => setPreferences({ style: value as 'cardinal' | 'ordinal' })}
              >
                <SelectTrigger id="number-to-words-style" className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cardinal">{t('toolbox.tools.numberToWords.styleCardinal')}</SelectItem>
                  <SelectItem value="ordinal">{t('toolbox.tools.numberToWords.styleOrdinal')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </ToolOptionGroup>

        {error && <ToolValidationMessage message={error} />}

        {output && (
          <ToolSection title={t('toolbox.tools.numberToWords.result')}>
            <ToolOutputBlock value={output} />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
