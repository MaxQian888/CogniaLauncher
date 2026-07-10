'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ToolSection,
  ToolTextArea,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { fillRandomValues } from '@/lib/toolbox/browser-api';
import { RefreshCw } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

const MAX_COUNT = 50;

type CaseStyle = 'upper' | 'lower';
type Separator = 'colon' | 'hyphen' | 'dot' | 'none';

const DEFAULT_PREFERENCES = {
  count: 5,
  caseStyle: 'upper' as CaseStyle,
  separator: 'colon' as Separator,
  locallyAdministered: false,
  unicast: true,
} as const;

function generateMacBytes(count: number): number[][] | null {
  const arr = new Uint32Array(count * 6);
  if (!fillRandomValues(arr)) return null;
  return Array.from({ length: count }, (_, i) =>
    Array.from({ length: 6 }, (_, j) => arr[i * 6 + j] % 256),
  );
}

function applyAddressBits(byte: number, locallyAdministered: boolean, unicast: boolean): number {
  let next = byte;
  next = locallyAdministered ? next | 0x02 : next & ~0x02;
  next = unicast ? next & ~0x01 : next | 0x01;
  return next & 0xff;
}

function formatMac(bytes: number[], caseStyle: CaseStyle, separator: Separator): string {
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0'));
  const cased = caseStyle === 'upper' ? hex.map((h) => h.toUpperCase()) : hex;
  if (separator === 'dot') {
    const groups: string[] = [];
    for (let i = 0; i < cased.length; i += 2) groups.push(cased[i] + cased[i + 1]);
    return groups.join('.');
  }
  const delimiter = separator === 'colon' ? ':' : separator === 'hyphen' ? '-' : '';
  return cased.join(delimiter);
}

export default function MacAddressGenerator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('mac-address-generator', DEFAULT_PREFERENCES);
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ getOutput });

  const count = Number(preferences.count) || 1;
  const caseStyle = preferences.caseStyle as CaseStyle;
  const separator = preferences.separator as Separator;

  const handleGenerate = useCallback(() => {
    if (count > MAX_COUNT) {
      setError(t('toolbox.tools.shared.countTooLarge', { limit: MAX_COUNT }));
      return;
    }
    const clamped = Math.max(1, Math.min(MAX_COUNT, count));
    const macBytesList = generateMacBytes(clamped);
    if (!macBytesList) {
      setError(t('toolbox.tools.shared.webCryptoUnavailable'));
      return;
    }
    const macs = macBytesList.map(([first, ...rest]) => {
      const nextFirst = applyAddressBits(first, preferences.locallyAdministered, preferences.unicast);
      return formatMac([nextFirst, ...rest], caseStyle, separator);
    });
    setError(null);
    setOutput(macs.join('\n'));
  }, [count, preferences.locallyAdministered, preferences.unicast, caseStyle, separator, t]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.macAddressGenerator.options')}>
          <ToolOptionGroup>
            <div className="space-y-1">
              <Label htmlFor="mac-count" className="text-xs">
                {t('toolbox.tools.macAddressGenerator.count')}
              </Label>
              <Input
                id="mac-count"
                type="number"
                min={1}
                max={MAX_COUNT}
                value={count}
                onChange={(e) =>
                  setPreferences({
                    count: Math.max(1, Math.min(MAX_COUNT, Number(e.target.value) || 1)),
                  })
                }
                className="w-24 h-8"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t('toolbox.tools.macAddressGenerator.letterCase')}</Label>
              <Select value={caseStyle} onValueChange={(value) => setPreferences({ caseStyle: value })}>
                <SelectTrigger className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="upper">{t('toolbox.tools.macAddressGenerator.caseUpper')}</SelectItem>
                  <SelectItem value="lower">{t('toolbox.tools.macAddressGenerator.caseLower')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">{t('toolbox.tools.macAddressGenerator.separator')}</Label>
              <Select value={separator} onValueChange={(value) => setPreferences({ separator: value })}>
                <SelectTrigger className="w-36 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="colon">{t('toolbox.tools.macAddressGenerator.separatorColon')}</SelectItem>
                  <SelectItem value="hyphen">{t('toolbox.tools.macAddressGenerator.separatorHyphen')}</SelectItem>
                  <SelectItem value="dot">{t('toolbox.tools.macAddressGenerator.separatorDot')}</SelectItem>
                  <SelectItem value="none">{t('toolbox.tools.macAddressGenerator.separatorNone')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="mac-local"
                checked={preferences.locallyAdministered}
                onCheckedChange={(checked) => setPreferences({ locallyAdministered: checked })}
              />
              <Label htmlFor="mac-local" className="text-sm">
                {t('toolbox.tools.macAddressGenerator.locallyAdministered')}
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="mac-unicast"
                checked={preferences.unicast}
                onCheckedChange={(checked) => setPreferences({ unicast: checked })}
              />
              <Label htmlFor="mac-unicast" className="text-sm">
                {t('toolbox.tools.macAddressGenerator.unicast')}
              </Label>
            </div>
          </ToolOptionGroup>

          <div className="mt-3">
            <Button onClick={handleGenerate} size="sm" className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              {t('toolbox.tools.macAddressGenerator.generate')}
            </Button>
          </div>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {output && (
          <ToolSection title={t('toolbox.tools.macAddressGenerator.output')}>
            <ToolTextArea
              label={t('toolbox.tools.macAddressGenerator.output')}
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
