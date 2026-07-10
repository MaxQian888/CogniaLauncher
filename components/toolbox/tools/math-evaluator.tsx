'use client';

import { useCallback, useMemo, useState } from 'react';
import { Parser } from 'expr-eval';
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

/** Lowercase aliases so expressions can use `pi` / `e` alongside expr-eval's built-in `PI` / `E`. */
const CONSTANTS = { pi: Math.PI, e: Math.E };

function formatResult(value: number): string {
  if (!Number.isFinite(value)) return value.toString();
  if (Number.isInteger(value)) return value.toString();
  return Number(value.toPrecision(12)).toString();
}

interface EvalState {
  result: string | null;
  error: string | null;
}

export default function MathEvaluator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const { result, error }: EvalState = useMemo(() => {
    const expression = input.trim();
    if (!expression) return { result: null, error: null };
    if (expression.length > TOOLBOX_LIMITS.converterChars) {
      return {
        result: null,
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }
    try {
      const value = Parser.evaluate(expression, CONSTANTS);
      if (typeof value !== 'number' || Number.isNaN(value)) {
        return { result: null, error: t('toolbox.tools.mathEvaluator.invalidExpression') };
      }
      return { result: formatResult(value), error: null };
    } catch {
      return { result: null, error: t('toolbox.tools.mathEvaluator.invalidExpression') };
    }
  }, [input, t]);

  const getOutput = useCallback(() => result ?? '', [result]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.mathEvaluator.input')}>
          <ToolTextArea
            label={t('toolbox.tools.mathEvaluator.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.mathEvaluator.placeholder')}
            showPaste
            showClear
            rows={3}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {result !== null && (
          <ToolSection title={t('toolbox.tools.mathEvaluator.result')}>
            <ToolOutputBlock value={result} />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
