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
import type { ToolComponentProps } from '@/types/toolbox';

interface ParsedIPv4 {
  value: number;
}

interface ParseError {
  error: 'invalidFormat' | 'invalidOctet' | 'invalidInteger';
}

function parseIPv4(raw: string): ParsedIPv4 | ParseError | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Binary: 4 groups of exactly 8 bits, dot-separated
  if (/^[01]{8}\.[01]{8}\.[01]{8}\.[01]{8}$/.test(trimmed)) {
    const value = trimmed
      .split('.')
      .reduce((acc, group) => ((acc << 8) | parseInt(group, 2)) >>> 0, 0);
    return { value };
  }

  // Hex: 0x-prefixed, up to 8 hex digits
  if (/^0[xX][0-9a-fA-F]{1,8}$/.test(trimmed)) {
    return { value: parseInt(trimmed, 16) >>> 0 };
  }

  // Dotted decimal
  const dottedMatch = trimmed.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (dottedMatch) {
    const octets = dottedMatch.slice(1, 5).map(Number);
    if (octets.some((o) => o > 255)) return { error: 'invalidOctet' };
    const value = ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
    return { value };
  }

  // Plain integer
  if (/^\d{1,10}$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isSafeInteger(num) || num > 0xffffffff) return { error: 'invalidInteger' };
    return { value: num >>> 0 };
  }

  return { error: 'invalidFormat' };
}

function toDotted(value: number): string {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 0xff).join('.');
}

function toBinary(value: number): string {
  return [24, 16, 8, 0]
    .map((shift) => ((value >>> shift) & 0xff).toString(2).padStart(8, '0'))
    .join('.');
}

function toHex(value: number): string {
  return `0x${value.toString(16).toUpperCase().padStart(8, '0')}`;
}

export default function Ipv4AddressConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const parsed = useMemo(() => parseIPv4(input), [input]);
  const result = parsed && 'value' in parsed ? parsed : null;
  const error = parsed && 'error' in parsed ? parsed.error : null;

  const getOutput = useCallback(() => (result ? toDotted(result.value) : ''), [result]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.ipv4AddressConverter.input')}>
          <ToolTextArea
            label={t('toolbox.tools.ipv4AddressConverter.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.ipv4AddressConverter.placeholder')}
            showPaste
            showClear
            rows={2}
            maxLength={64}
          />
        </ToolSection>

        {error && (
          <ToolValidationMessage message={t(`toolbox.tools.ipv4AddressConverter.${error}`)} />
        )}

        {result && (
          <ToolSection title={t('toolbox.tools.ipv4AddressConverter.results')}>
            <div className="grid gap-3 sm:grid-cols-2">
              <ToolOutputBlock
                label={t('toolbox.tools.ipv4AddressConverter.dotted')}
                value={toDotted(result.value)}
                breakAll
              />
              <ToolOutputBlock
                label={t('toolbox.tools.ipv4AddressConverter.integer')}
                value={String(result.value)}
                breakAll
              />
              <ToolOutputBlock
                label={t('toolbox.tools.ipv4AddressConverter.hex')}
                value={toHex(result.value)}
                breakAll
              />
              <ToolOutputBlock
                label={t('toolbox.tools.ipv4AddressConverter.binary')}
                value={toBinary(result.value)}
                breakAll
              />
            </div>
          </ToolSection>
        )}
      </div>
    </div>
  );
}
