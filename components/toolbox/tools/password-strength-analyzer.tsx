'use client';

import { useMemo, useState } from 'react';
import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import * as zxcvbnCommonPackage from '@zxcvbn-ts/language-common';
import * as zxcvbnEnPackage from '@zxcvbn-ts/language-en';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ToolSection } from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import type { ToolComponentProps } from '@/types/toolbox';
import { cn } from '@/lib/utils';
import { Eye, EyeOff } from 'lucide-react';

// Build the estimator once at module load with the common + English dictionaries
// and keyboard graphs (per zxcvbn-ts 4.x docs — the functional zxcvbn/zxcvbnOptions
// API was removed in favor of ZxcvbnFactory).
const zxcvbnFactory = new ZxcvbnFactory({
  dictionary: {
    ...zxcvbnCommonPackage.dictionary,
    ...zxcvbnEnPackage.dictionary,
  },
  graphs: zxcvbnCommonPackage.adjacencyGraphs,
  translations: zxcvbnEnPackage.translations,
});

type StrengthResult = ReturnType<typeof zxcvbnFactory.check>;

// Segment fill colors for scores 0..4 (weak → strong).
const SCORE_COLORS = [
  'bg-red-500',
  'bg-orange-500',
  'bg-yellow-500',
  'bg-lime-500',
  'bg-green-500',
] as const;

export default function PasswordStrengthAnalyzer({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);

  // Output-only sensitive tool: accept injected input (deep-link / "send to...")
  // but never expose output — the registry marks it sensitiveOutput.
  useToolIO({ onInject: setPassword });

  const result = useMemo<StrengthResult | null>(
    () => (password ? zxcvbnFactory.check(password) : null),
    [password],
  );

  const score = result?.score ?? 0;
  const warning = result?.feedback.warning ?? '';
  const suggestions = result?.feedback.suggestions ?? [];

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.passwordStrengthAnalyzer.input')}>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="pw-strength-input">
                {t('toolbox.tools.passwordStrengthAnalyzer.input')}
              </Label>
              <div className="relative">
                <Input
                  id="pw-strength-input"
                  type={show ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('toolbox.tools.passwordStrengthAnalyzer.inputPlaceholder')}
                  autoComplete="off"
                  className="pr-10 font-mono"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                >
                  {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('toolbox.tools.passwordStrengthAnalyzer.localOnly')}
            </p>
          </div>
        </ToolSection>

        {result && (
          <ToolSection>
            <div className="space-y-4" data-testid="pw-strength-analysis">
              <div className="space-y-1.5">
                <div className="flex gap-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className={cn(
                        'h-1.5 flex-1 rounded-full',
                        i <= score ? SCORE_COLORS[score] : 'bg-secondary',
                      )}
                    />
                  ))}
                </div>
                <p className="text-sm font-medium">
                  {t(`toolbox.tools.passwordStrengthAnalyzer.score${score}`)}
                </p>
              </div>

              <div className="space-y-1 text-sm">
                <p className="text-muted-foreground">
                  {t('toolbox.tools.passwordStrengthAnalyzer.crackTime', {
                    time: result.crackTimes.offlineFastHashingXPerSecond.display,
                  })}
                </p>
                <p className="text-muted-foreground">
                  {t('toolbox.tools.passwordStrengthAnalyzer.guesses', {
                    count: result.guesses.toLocaleString(),
                  })}
                </p>
              </div>

              {warning && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-amber-600 dark:text-amber-500">
                    {t('toolbox.tools.passwordStrengthAnalyzer.warning')}
                  </p>
                  <p className="text-sm text-muted-foreground">{warning}</p>
                </div>
              )}

              {suggestions.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold">
                    {t('toolbox.tools.passwordStrengthAnalyzer.suggestions')}
                  </p>
                  <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
                    {suggestions.map((suggestion, i) => (
                      <li key={i}>{suggestion}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </ToolSection>
        )}
      </div>
    </div>
  );
}
