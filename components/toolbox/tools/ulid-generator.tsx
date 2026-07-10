'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ToolSection,
  ToolTextArea,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { fillRandomValues, supportsRandomValues } from '@/lib/toolbox/browser-api';
import { RefreshCw } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

const CROCKFORD_BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const DEFAULT_PREFERENCES = {
  count: 5,
} as const;

function encodeTime(timestamp: number): string {
  let time = timestamp;
  let str = '';
  for (let i = 0; i < 10; i++) {
    const mod = time % 32;
    str = CROCKFORD_BASE32[mod] + str;
    time = (time - mod) / 32;
  }
  return str;
}

function encodeRandomness(): string | null {
  const arr = new Uint32Array(16);
  if (!fillRandomValues(arr)) return null;
  return Array.from(arr, (v) => CROCKFORD_BASE32[v % 32]).join('');
}

export default function UlidGenerator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('ulid-generator', DEFAULT_PREFERENCES);
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ getOutput });

  const count = Number(preferences.count) || 1;

  const handleGenerate = useCallback(() => {
    if (!supportsRandomValues()) {
      setError(t('toolbox.tools.shared.webCryptoUnavailable'));
      return;
    }
    if (count > TOOLBOX_LIMITS.generatorCount) {
      setError(t('toolbox.tools.shared.countTooLarge', { limit: TOOLBOX_LIMITS.generatorCount }));
      return;
    }
    const clamped = Math.max(1, Math.min(TOOLBOX_LIMITS.generatorCount, count));
    const timePart = encodeTime(Date.now());
    const results: string[] = [];
    for (let i = 0; i < clamped; i++) {
      const randomPart = encodeRandomness();
      if (randomPart === null) {
        setError(t('toolbox.tools.shared.webCryptoUnavailable'));
        return;
      }
      results.push(timePart + randomPart);
    }
    setError(null);
    setOutput(results.join('\n'));
  }, [count, t]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.ulidGenerator.options')}>
          <ToolOptionGroup>
            <div className="space-y-1">
              <Label htmlFor="ulid-count" className="text-xs">
                {t('toolbox.tools.ulidGenerator.count')}
              </Label>
              <Input
                id="ulid-count"
                type="number"
                min={1}
                max={TOOLBOX_LIMITS.generatorCount}
                value={count}
                onChange={(e) => setPreferences({ count: Math.max(1, Number(e.target.value) || 1) })}
                className="w-24 h-8"
              />
            </div>
          </ToolOptionGroup>

          <div className="mt-3">
            <Button onClick={handleGenerate} size="sm" className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              {t('toolbox.tools.ulidGenerator.generate')}
            </Button>
          </div>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {output && (
          <ToolSection title={t('toolbox.tools.ulidGenerator.output')}>
            <ToolTextArea
              label={t('toolbox.tools.ulidGenerator.output')}
              value={output}
              readOnly
              rows={Math.min(12, Math.max(3, count))}
              showCopy
            />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
