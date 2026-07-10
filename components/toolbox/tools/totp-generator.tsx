'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ToolActionRow,
  ToolOptionGroup,
  ToolOutputBlock,
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { RefreshCw } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const DIGIT_OPTIONS = [6, 8] as const;
const PERIOD_OPTIONS = [15, 30, 60] as const;
const ALGORITHMS = ['SHA-1', 'SHA-256', 'SHA-512'] as const;

const DEFAULT_PREFERENCES = {
  digits: 6,
  period: 30,
  algorithm: 'SHA-1',
} as const;

function isSubtleCryptoAvailable(): boolean {
  return (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.subtle !== 'undefined'
  );
}

function base32Decode(input: string): Uint8Array<ArrayBuffer> {
  const sanitized = input.toUpperCase().replace(/=+$/g, '').replace(/\s+/g, '');
  if (!sanitized || !/^[A-Z2-7]+$/.test(sanitized)) {
    throw new Error('invalid-secret');
  }
  let bits = '';
  for (const char of sanitized) {
    bits += BASE32_ALPHABET.indexOf(char).toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Uint8Array.from(bytes);
}

function counterToBytes(counter: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(8);
  let value = counter;
  for (let i = 7; i >= 0; i -= 1) {
    bytes[i] = value & 0xff;
    value = Math.floor(value / 256);
  }
  return bytes;
}

function truncateHotp(hmac: Uint8Array, digits: number): string {
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (binCode % 10 ** digits).toString().padStart(digits, '0');
}

async function computeTotpCode(
  secretBytes: Uint8Array<ArrayBuffer>,
  counter: number,
  algorithm: string,
  digits: number,
): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign'],
  );
  const signature = await globalThis.crypto.subtle.sign('HMAC', key, counterToBytes(counter));
  return truncateHotp(new Uint8Array(signature), digits);
}

// Module-level 1-second clock external store (same recipe as
// hooks/shared/use-now-minute.ts, at second granularity): getSnapshot reads a
// cached value so it stays pure during render; a shared interval advances it
// and notifies subscribers so the countdown keeps ticking.
let clockNow = Date.now();
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;

function subscribeClock(listener: () => void): () => void {
  clockListeners.add(listener);
  if (clockTimer === null) {
    clockTimer = setInterval(() => {
      clockNow = Date.now();
      for (const notify of clockListeners) notify();
    }, 1000);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && clockTimer !== null) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

function getClockSnapshot(): number {
  return clockNow;
}

function useTickingNow(): number {
  return useSyncExternalStore(subscribeClock, getClockSnapshot, getClockSnapshot);
}

export default function TotpGenerator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('totp-generator', DEFAULT_PREFERENCES);
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [computeError, setComputeError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const now = useTickingNow();
  const period = preferences.period;
  const nowSeconds = Math.floor(now / 1000);
  const counter = Math.floor(nowSeconds / period);
  const secondsRemaining = period - (nowSeconds % period);

  const canCompute = secret.trim().length > 0;

  // Pure, render-time validation — no effect needed for these guard checks.
  const secretBytes = useMemo(() => {
    if (!canCompute) return null;
    try {
      return base32Decode(secret);
    } catch {
      return null;
    }
  }, [canCompute, secret]);

  const validationError = useMemo(() => {
    if (!canCompute) return null;
    if (!secretBytes) return t('toolbox.tools.totpGenerator.invalidSecret');
    if (!isSubtleCryptoAvailable()) return t('toolbox.tools.shared.webCryptoUnavailable');
    return null;
  }, [canCompute, secretBytes, t]);

  // The effect only performs the genuine async TOTP computation; it never
  // calls setState synchronously in a guard branch.
  useEffect(() => {
    if (!canCompute || validationError || !secretBytes) return;

    let cancelled = false;
    void (async () => {
      try {
        const result = await computeTotpCode(secretBytes, counter, preferences.algorithm, preferences.digits);
        if (cancelled) return;
        setCode(result);
        setComputeError(null);
      } catch {
        if (cancelled) return;
        setCode('');
        setComputeError(t('toolbox.tools.totpGenerator.computeFailed'));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    canCompute,
    validationError,
    secretBytes,
    counter,
    preferences.algorithm,
    preferences.digits,
    refreshNonce,
    t,
  ]);

  const error = validationError ?? computeError;
  const displayCode = canCompute && !validationError ? code : '';

  const getOutput = useCallback(() => displayCode, [displayCode]);
  useToolIO({ onInject: setSecret, getOutput });

  const handleRefresh = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.totpGenerator.secret')}>
          <ToolTextArea
            label={t('toolbox.tools.totpGenerator.secret')}
            value={secret}
            onChange={setSecret}
            placeholder={t('toolbox.tools.totpGenerator.secretPlaceholder')}
            showPaste
            showClear
            rows={2}
          />
        </ToolSection>

        <ToolSection title={t('toolbox.tools.totpGenerator.options')}>
          <ToolOptionGroup>
            <div className="flex items-center gap-2">
              <Label className="text-xs">{t('toolbox.tools.totpGenerator.digits')}</Label>
              <Select
                value={String(preferences.digits)}
                onValueChange={(value) => setPreferences({ digits: Number(value) })}
              >
                <SelectTrigger className="w-24 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIGIT_OPTIONS.map((digit) => (
                    <SelectItem key={digit} value={String(digit)}>
                      {digit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs">{t('toolbox.tools.totpGenerator.period')}</Label>
              <Select
                value={String(preferences.period)}
                onValueChange={(value) => setPreferences({ period: Number(value) })}
              >
                <SelectTrigger className="w-24 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PERIOD_OPTIONS.map((periodOption) => (
                    <SelectItem key={periodOption} value={String(periodOption)}>
                      {periodOption}s
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs">{t('toolbox.tools.totpGenerator.algorithm')}</Label>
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
          </ToolOptionGroup>
        </ToolSection>

        <ToolActionRow>
          <Button onClick={handleRefresh} size="sm" variant="outline" className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" />
            {t('toolbox.tools.totpGenerator.generate')}
          </Button>
        </ToolActionRow>

        {error && <ToolValidationMessage message={error} />}

        {displayCode && (
          <ToolSection
            title={t('toolbox.tools.totpGenerator.code')}
            headerRight={
              <div className="flex items-center gap-1.5">
                <Badge variant="secondary" className="font-mono text-xs">
                  {t('toolbox.tools.totpGenerator.counter', { counter: String(counter) })}
                </Badge>
                <Badge variant="outline" className="font-mono text-xs">
                  {t('toolbox.tools.totpGenerator.secondsRemaining', {
                    seconds: String(secondsRemaining),
                  })}
                </Badge>
              </div>
            }
          >
            <ToolOutputBlock value={displayCode} />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
