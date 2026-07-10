'use client';

import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ToolSection,
  ToolOutputBlock,
  ToolValidationMessage,
  ToolOptionGroup,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

type PercentMode = 'ofY' | 'whatPercent' | 'change';
type Translate = (key: string, params?: Record<string, string | number>) => string;

const MODES: PercentMode[] = ['ofY', 'whatPercent', 'change'];

const DEFAULT_PREFERENCES = { mode: 'ofY' } as const;

function isPercentMode(value: string): value is PercentMode {
  return (MODES as string[]).includes(value);
}

function formatValue(value: number): string {
  if (!Number.isFinite(value)) return value.toString();
  if (Number.isInteger(value)) return value.toString();
  return Number(value.toPrecision(10)).toString();
}

interface ComputeResult {
  value: string | null;
  error: string | null;
  explanation: string | null;
}

function compute(mode: PercentMode, x: number, y: number, t: Translate): ComputeResult {
  if (mode === 'ofY') {
    const result = formatValue((x / 100) * y);
    return {
      value: result,
      error: null,
      explanation: t('toolbox.tools.percentageCalculator.explanation_ofY', { x, y, result }),
    };
  }
  if (mode === 'whatPercent') {
    if (y === 0) {
      return { value: null, error: t('toolbox.tools.percentageCalculator.divideByZero'), explanation: null };
    }
    const result = formatValue((x / y) * 100);
    return {
      value: result,
      error: null,
      explanation: t('toolbox.tools.percentageCalculator.explanation_whatPercent', { x, y, result }),
    };
  }
  if (x === 0) {
    return { value: null, error: t('toolbox.tools.percentageCalculator.divideByZero'), explanation: null };
  }
  const result = formatValue(((y - x) / x) * 100);
  return {
    value: result,
    error: null,
    explanation: t('toolbox.tools.percentageCalculator.explanation_change', { x, y, result }),
  };
}

export default function PercentageCalculator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('percentage-calculator', DEFAULT_PREFERENCES);
  const mode: PercentMode = isPercentMode(preferences.mode) ? preferences.mode : 'ofY';
  const [xValue, setXValue] = useState('');
  const [yValue, setYValue] = useState('');

  const { value, error, explanation } = useMemo(() => {
    const xTrimmed = xValue.trim();
    const yTrimmed = yValue.trim();
    if (!xTrimmed || !yTrimmed) return { value: null, error: null, explanation: null };
    if (xTrimmed.length > TOOLBOX_LIMITS.converterChars || yTrimmed.length > TOOLBOX_LIMITS.converterChars) {
      return {
        value: null,
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
        explanation: null,
      };
    }
    const x = Number(xTrimmed);
    const y = Number(yTrimmed);
    if (Number.isNaN(x) || Number.isNaN(y)) {
      return { value: null, error: t('toolbox.tools.percentageCalculator.invalidNumber'), explanation: null };
    }
    return compute(mode, x, y, t);
  }, [xValue, yValue, mode, t]);

  const getOutput = useCallback(() => value ?? '', [value]);
  useToolIO({ getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={t('toolbox.tools.percentageCalculator.name')}
          description={t('toolbox.tools.percentageCalculator.desc')}
        >
          <ToolOptionGroup>
            {MODES.map((m) => (
              <Button
                key={m}
                type="button"
                size="sm"
                variant={mode === m ? 'default' : 'outline'}
                aria-pressed={mode === m}
                onClick={() => setPreferences({ mode: m })}
              >
                {t(`toolbox.tools.percentageCalculator.mode_${m}`)}
              </Button>
            ))}
          </ToolOptionGroup>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="percentage-x" className="text-xs text-muted-foreground">
                {t(`toolbox.tools.percentageCalculator.xLabel_${mode}`)}
              </Label>
              <Input
                id="percentage-x"
                value={xValue}
                onChange={(e) => setXValue(e.target.value)}
                placeholder="0"
                inputMode="decimal"
                className="font-mono"
                maxLength={TOOLBOX_LIMITS.converterChars}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="percentage-y" className="text-xs text-muted-foreground">
                {t(`toolbox.tools.percentageCalculator.yLabel_${mode}`)}
              </Label>
              <Input
                id="percentage-y"
                value={yValue}
                onChange={(e) => setYValue(e.target.value)}
                placeholder="0"
                inputMode="decimal"
                className="font-mono"
                maxLength={TOOLBOX_LIMITS.converterChars}
              />
            </div>
          </div>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {value !== null && (
          <ToolSection title={t('toolbox.tools.percentageCalculator.result')}>
            <ToolOutputBlock value={value} />
            {explanation && <p className="mt-2 text-xs text-muted-foreground">{explanation}</p>}
          </ToolSection>
        )}
      </div>
    </div>
  );
}
