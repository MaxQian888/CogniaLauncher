'use client';

import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

/* ---------------------------------------------------------------------------
 * Preferences
 * --------------------------------------------------------------------------- */

type Format = 'binary' | 'hex' | 'decimal' | 'unicode';

const DEFAULT_PREFERENCES = {
  format: 'binary' as Format,
  direction: 'encode' as 'encode' | 'decode',
  separator: ' ',
} as const;

/* ---------------------------------------------------------------------------
 * Manual UTF-8 <-> byte conversion (avoids relying on TextEncoder/TextDecoder
 * so behavior is identical across browser, Tauri, and test environments).
 * --------------------------------------------------------------------------- */

function utf8Encode(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const codePoint = text.codePointAt(i) ?? 0;
    if (codePoint > 0xffff) i += 1; // consume the low surrogate of the pair
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return bytes;
}

function isContinuationByte(byte: number | undefined): byte is number {
  return byte !== undefined && (byte & 0xc0) === 0x80;
}

function utf8Decode(bytes: number[]): string | null {
  let result = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      result += String.fromCharCode(b0);
      i += 1;
    } else if ((b0 & 0xe0) === 0xc0) {
      const b1 = bytes[i + 1];
      if (!isContinuationByte(b1)) return null;
      result += String.fromCodePoint(((b0 & 0x1f) << 6) | (b1 & 0x3f));
      i += 2;
    } else if ((b0 & 0xf0) === 0xe0) {
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      if (!isContinuationByte(b1) || !isContinuationByte(b2)) return null;
      result += String.fromCodePoint(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
      i += 3;
    } else if ((b0 & 0xf8) === 0xf0) {
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      const b3 = bytes[i + 3];
      if (!isContinuationByte(b1) || !isContinuationByte(b2) || !isContinuationByte(b3)) return null;
      result += String.fromCodePoint(
        ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f),
      );
      i += 4;
    } else {
      return null;
    }
  }
  return result;
}

/* ---------------------------------------------------------------------------
 * Encoding helpers
 * --------------------------------------------------------------------------- */

function encodeBytes(text: string, format: 'binary' | 'hex' | 'decimal', separator: string): string {
  const bytes = utf8Encode(text);
  const parts = bytes.map((b) => {
    if (format === 'binary') return b.toString(2).padStart(8, '0');
    if (format === 'hex') return b.toString(16).padStart(2, '0');
    return b.toString(10);
  });
  return parts.join(separator);
}

function encodeUnicode(text: string, separator: string): string {
  const parts: string[] = [];
  for (let i = 0; i < text.length; i += 1) {
    parts.push(`\\u${text.charCodeAt(i).toString(16).padStart(4, '0')}`);
  }
  return parts.join(separator);
}

function splitTokens(raw: string, width: number, separator: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (separator) {
    return trimmed
      .split(separator)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const cleaned = trimmed.replace(/\s+/g, '');
  const tokens: string[] = [];
  for (let i = 0; i < cleaned.length; i += width) {
    tokens.push(cleaned.slice(i, i + width));
  }
  return tokens;
}

function decodeBytes(
  raw: string,
  format: 'binary' | 'hex' | 'decimal',
  separator: string,
): { text?: string; error?: boolean } {
  const width = format === 'binary' ? 8 : format === 'hex' ? 2 : 0;
  if (!separator && format === 'decimal') return { error: true };
  const tokens = splitTokens(raw, width, separator);
  if (tokens.length === 0) return { error: true };

  const radix = format === 'binary' ? 2 : format === 'hex' ? 16 : 10;
  const bytes: number[] = [];
  for (const token of tokens) {
    const value = parseInt(token, radix);
    if (!Number.isInteger(value) || value < 0 || value > 255) return { error: true };
    bytes.push(value);
  }
  const text = utf8Decode(bytes);
  if (text === null) return { error: true };
  return { text };
}

function decodeUnicode(raw: string, separator: string): { text?: string; error?: boolean } {
  let cleaned = raw.trim();
  if (separator) cleaned = cleaned.split(separator).join('');
  cleaned = cleaned.replace(/\s+/g, '');
  if (!cleaned) return { error: true };
  if (!/^(\\u[0-9a-fA-F]{4})+$/.test(cleaned)) return { error: true };
  const codes = cleaned.match(/\\u([0-9a-fA-F]{4})/g) ?? [];
  const text = codes.map((c) => String.fromCharCode(parseInt(c.slice(2), 16))).join('');
  return { text };
}

/* ---------------------------------------------------------------------------
 * Component
 * --------------------------------------------------------------------------- */

export default function TextToBinary({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('text-to-binary', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  const isEncoding = preferences.direction === 'encode';
  const format = preferences.format as Format;

  const { output, error } = useMemo(() => {
    if (!input.trim()) return { output: '', error: null as string | null };
    if (input.length > TOOLBOX_LIMITS.converterChars) {
      return {
        output: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }

    if (isEncoding) {
      const result =
        format === 'unicode'
          ? encodeUnicode(input, preferences.separator)
          : encodeBytes(input, format, preferences.separator);
      return { output: result, error: null };
    }

    const result =
      format === 'unicode'
        ? decodeUnicode(input, preferences.separator)
        : decodeBytes(input, format, preferences.separator);
    if (result.error || result.text === undefined) {
      return { output: '', error: t('toolbox.tools.textToBinary.invalidInput') };
    }
    return { output: result.text, error: null };
  }, [input, isEncoding, format, preferences.separator, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  const toggleDirection = useCallback(() => {
    setPreferences({ direction: isEncoding ? 'decode' : 'encode' });
  }, [isEncoding, setPreferences]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={
            isEncoding
              ? t('toolbox.tools.textToBinary.textInput')
              : t('toolbox.tools.textToBinary.encodedInput')
          }
        >
          <ToolTextArea
            label={
              isEncoding
                ? t('toolbox.tools.textToBinary.textInput')
                : t('toolbox.tools.textToBinary.encodedInput')
            }
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.textToBinary.placeholder')}
            showPaste
            showClear
            rows={6}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        <div className="flex flex-col items-center gap-3">
          <ToolOptionGroup>
            <div className="flex items-center gap-2">
              <Label htmlFor="text-to-binary-format" className="text-xs whitespace-nowrap">
                {t('toolbox.tools.textToBinary.format')}
              </Label>
              <Select
                value={preferences.format}
                onValueChange={(value) => setPreferences({ format: value as Format })}
              >
                <SelectTrigger id="text-to-binary-format" className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="binary">{t('toolbox.tools.textToBinary.formatBinary')}</SelectItem>
                  <SelectItem value="hex">{t('toolbox.tools.textToBinary.formatHex')}</SelectItem>
                  <SelectItem value="decimal">{t('toolbox.tools.textToBinary.formatDecimal')}</SelectItem>
                  <SelectItem value="unicode">{t('toolbox.tools.textToBinary.formatUnicode')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="text-to-binary-separator" className="text-xs whitespace-nowrap">
                {t('toolbox.tools.textToBinary.separator')}
              </Label>
              <Input
                id="text-to-binary-separator"
                value={preferences.separator}
                onChange={(e) => setPreferences({ separator: e.target.value })}
                className="h-8 w-20 font-mono text-sm"
                maxLength={8}
              />
            </div>
          </ToolOptionGroup>

          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 rounded-full"
            onClick={toggleDirection}
            aria-label={
              isEncoding
                ? t('toolbox.tools.textToBinary.directionEncode')
                : t('toolbox.tools.textToBinary.directionDecode')
            }
          >
            {isEncoding ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
          </Button>
        </div>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection
          title={
            isEncoding
              ? t('toolbox.tools.textToBinary.encodedOutput')
              : t('toolbox.tools.textToBinary.textOutput')
          }
        >
          <ToolTextArea
            label={
              isEncoding
                ? t('toolbox.tools.textToBinary.encodedOutput')
                : t('toolbox.tools.textToBinary.textOutput')
            }
            value={output}
            readOnly
            rows={6}
          />
        </ToolSection>
      </div>
    </div>
  );
}
