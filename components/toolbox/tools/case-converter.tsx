'use client';

import { useMemo, useState } from 'react';
import {
  ToolSection,
  ToolTextArea,
  ToolOutputBlock,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

function splitWords(input: string): string[] {
  return input
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

const upperFirst = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

interface CaseDef {
  key: string;
  convert: (words: string[], raw: string) => string;
}

const CASES: CaseDef[] = [
  { key: 'camel', convert: (w) => w.map((x, i) => (i === 0 ? x : upperFirst(x))).join('') },
  { key: 'pascal', convert: (w) => w.map(upperFirst).join('') },
  { key: 'snake', convert: (w) => w.join('_') },
  { key: 'constant', convert: (w) => w.join('_').toUpperCase() },
  { key: 'kebab', convert: (w) => w.join('-') },
  { key: 'train', convert: (w) => w.map(upperFirst).join('-') },
  { key: 'dot', convert: (w) => w.join('.') },
  { key: 'path', convert: (w) => w.join('/') },
  { key: 'title', convert: (w) => w.map(upperFirst).join(' ') },
  { key: 'sentence', convert: (w) => (w.length ? upperFirst(w.join(' ')) : '') },
  { key: 'lower', convert: (_w, raw) => raw.toLowerCase() },
  { key: 'upper', convert: (_w, raw) => raw.toUpperCase() },
];

export default function CaseConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');
  useToolIO({ onInject: setInput });

  const outputs = useMemo(() => {
    const words = splitWords(input);
    return CASES.map((c) => ({ key: c.key, value: c.convert(words, input) }));
  }, [input]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.caseConverter.input')}>
          <ToolTextArea
            label={t('toolbox.tools.caseConverter.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.caseConverter.placeholder')}
            showPaste
            showClear
            rows={3}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {input.trim() && (
          <ToolSection title={t('toolbox.tools.caseConverter.results')}>
            <div className="grid gap-3 sm:grid-cols-2">
              {outputs.map((out) => (
                <ToolOutputBlock
                  key={out.key}
                  label={t(`toolbox.tools.caseConverter.case_${out.key}`)}
                  value={out.value}
                  breakAll
                />
              ))}
            </div>
          </ToolSection>
        )}
      </div>
    </div>
  );
}
