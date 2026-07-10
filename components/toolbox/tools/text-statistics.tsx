'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { ToolSection, ToolTextArea } from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

interface TextStats {
  characters: number;
  charactersNoSpaces: number;
  words: number;
  lines: number;
  sentences: number;
  paragraphs: number;
  bytes: number;
  readingMinutes: number;
}

function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const matches = trimmed.match(/[^.!?]+[.!?]+/g);
  return matches && matches.length > 0 ? matches.length : 1;
}

function countParagraphs(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\n\s*\n+/).filter((p) => p.trim().length > 0).length;
}

function computeStats(text: string): TextStats {
  const words = (text.match(/\S+/g) ?? []).length;
  return {
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, '').length,
    words,
    lines: text.split('\n').length,
    sentences: countSentences(text),
    paragraphs: countParagraphs(text),
    bytes: new TextEncoder().encode(text).length,
    readingMinutes: Math.max(1, Math.ceil(words / 200)),
  };
}

export default function TextStatistics({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');
  useToolIO({ onInject: setInput });

  const stats = useMemo(() => (input.trim() ? computeStats(input) : null), [input]);

  const cards = stats
    ? [
        { key: 'characters', label: t('toolbox.tools.textStatistics.characters'), value: stats.characters.toLocaleString() },
        { key: 'charactersNoSpaces', label: t('toolbox.tools.textStatistics.charactersNoSpaces'), value: stats.charactersNoSpaces.toLocaleString() },
        { key: 'words', label: t('toolbox.tools.textStatistics.words'), value: stats.words.toLocaleString() },
        { key: 'lines', label: t('toolbox.tools.textStatistics.lines'), value: stats.lines.toLocaleString() },
        { key: 'sentences', label: t('toolbox.tools.textStatistics.sentences'), value: stats.sentences.toLocaleString() },
        { key: 'paragraphs', label: t('toolbox.tools.textStatistics.paragraphs'), value: stats.paragraphs.toLocaleString() },
        { key: 'bytes', label: t('toolbox.tools.textStatistics.bytes'), value: stats.bytes.toLocaleString() },
        {
          key: 'readingTime',
          label: t('toolbox.tools.textStatistics.readingTime'),
          value: t('toolbox.tools.textStatistics.readingTimeValue', { minutes: stats.readingMinutes }),
        },
      ]
    : [];

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.textStatistics.input')}>
          <ToolTextArea
            label={t('toolbox.tools.textStatistics.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.textStatistics.placeholder')}
            showPaste
            showClear
            rows={8}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {stats && (
          <ToolSection title={t('toolbox.tools.textStatistics.results')}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {cards.map((card) => (
                <Card key={card.key} data-testid={`stat-${card.key}`}>
                  <CardContent className="p-3 text-center">
                    <p className="text-xl font-semibold tabular-nums">{card.value}</p>
                    <p className="text-xs text-muted-foreground">{card.label}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </ToolSection>
        )}
      </div>
    </div>
  );
}
