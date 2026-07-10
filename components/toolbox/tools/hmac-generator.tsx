'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ToolSection,
  ToolTextArea,
  ToolOutputBlock,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

const ALGORITHMS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
const ENCODINGS = ['hex', 'base64'] as const;

const DEFAULT_PREFERENCES = {
  algorithm: 'SHA-256',
  encoding: 'hex',
} as const;

function isSubtleCryptoAvailable(): boolean {
  return (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.subtle !== 'undefined'
  );
}

function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function bufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  new Uint8Array(buffer).forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

export default function HmacGenerator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences(
    'hmac-generator',
    DEFAULT_PREFERENCES,
  );
  const [message, setMessage] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [output, setOutput] = useState('');
  const [computeError, setComputeError] = useState<string | null>(null);

  const canCompute = message.trim().length > 0 && secretKey.length > 0;

  // Pure, render-time validation — no effect needed for these guard checks.
  const validationError = useMemo(() => {
    if (!canCompute) return null;
    if (message.length > TOOLBOX_LIMITS.converterChars) {
      return t('toolbox.tools.shared.inputTooLarge', {
        limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
      });
    }
    if (!isSubtleCryptoAvailable()) {
      return t('toolbox.tools.shared.webCryptoUnavailable');
    }
    return null;
  }, [canCompute, message, t]);

  // The effect only performs the genuine async HMAC computation; it never
  // calls setState synchronously in a guard branch.
  useEffect(() => {
    if (!canCompute || validationError) return;

    let cancelled = false;
    const encoder = new TextEncoder();

    void (async () => {
      try {
        const cryptoKey = await globalThis.crypto.subtle.importKey(
          'raw',
          encoder.encode(secretKey),
          { name: 'HMAC', hash: preferences.algorithm },
          false,
          ['sign'],
        );
        const signature = await globalThis.crypto.subtle.sign(
          'HMAC',
          cryptoKey,
          encoder.encode(message),
        );
        if (cancelled) return;
        setOutput(
          preferences.encoding === 'base64'
            ? bufferToBase64(signature)
            : bufferToHex(signature),
        );
        setComputeError(null);
      } catch (err) {
        if (cancelled) return;
        setOutput('');
        setComputeError(
          err instanceof Error
            ? err.message
            : t('toolbox.tools.hmacGenerator.computeFailed'),
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [canCompute, validationError, message, secretKey, preferences.algorithm, preferences.encoding, t]);

  const error = validationError ?? computeError;
  const displayOutput = canCompute && !validationError ? output : '';

  const getOutput = useCallback(() => displayOutput, [displayOutput]);
  useToolIO({ onInject: setMessage, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.hmacGenerator.message')}>
          <ToolTextArea
            label={t('toolbox.tools.hmacGenerator.message')}
            value={message}
            onChange={setMessage}
            placeholder={t('toolbox.tools.hmacGenerator.messagePlaceholder')}
            showPaste
            showClear
            rows={6}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        <ToolSection title={t('toolbox.tools.hmacGenerator.options')}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="hmac-secret-key" className="text-sm font-medium">
                {t('toolbox.tools.hmacGenerator.secretKey')}
              </Label>
              <Input
                id="hmac-secret-key"
                value={secretKey}
                onChange={(e) => setSecretKey(e.target.value)}
                placeholder={t('toolbox.tools.hmacGenerator.secretKeyPlaceholder')}
                className="font-mono text-sm"
              />
            </div>
            <ToolOptionGroup>
              <div className="flex items-center gap-2">
                <Label className="text-xs">{t('toolbox.tools.hmacGenerator.algorithm')}</Label>
                <Select
                  value={preferences.algorithm}
                  onValueChange={(value) => setPreferences({ algorithm: value })}
                >
                  <SelectTrigger className="w-32 h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ALGORITHMS.map((algo) => (
                      <SelectItem key={algo} value={algo}>
                        {algo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs">
                  {t('toolbox.tools.hmacGenerator.outputEncoding')}
                </Label>
                <Select
                  value={preferences.encoding}
                  onValueChange={(value) => setPreferences({ encoding: value })}
                >
                  <SelectTrigger className="w-28 h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ENCODINGS.map((encoding) => (
                      <SelectItem key={encoding} value={encoding}>
                        {t(`toolbox.tools.hmacGenerator.encoding_${encoding}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </ToolOptionGroup>
          </div>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {displayOutput && (
          <ToolSection title={t('toolbox.tools.hmacGenerator.output')}>
            <ToolOutputBlock value={displayOutput} breakAll />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
