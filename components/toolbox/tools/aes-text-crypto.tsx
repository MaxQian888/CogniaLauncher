'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { Lock, Unlock } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

const SALT_BYTES = 16;
const IV_BYTES = 12;
const PBKDF2_ITERATIONS = 100_000;

const DEFAULT_PREFERENCES = {
  direction: 'encrypt',
} as const;

function isSubtleCryptoAvailable(): boolean {
  return (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.subtle !== 'undefined'
  );
}

function bytesToBase64(bytes: Uint8Array<ArrayBuffer>): string {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  return new Uint8Array(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: 'encrypt' | 'decrypt',
): Promise<CryptoKey> {
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return globalThis.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

async function encryptText(passphrase: string, plaintext: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  globalThis.crypto.getRandomValues(salt);
  const iv = new Uint8Array(IV_BYTES);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, 'encrypt');
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext),
  );

  const combined = new Uint8Array(salt.length + iv.length + ciphertext.byteLength);
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(new Uint8Array(ciphertext), salt.length + iv.length);
  return bytesToBase64(combined);
}

async function decryptText(passphrase: string, encoded: string): Promise<string> {
  let combined: Uint8Array<ArrayBuffer>;
  try {
    combined = base64ToBytes(encoded.trim());
  } catch {
    throw new Error('malformed');
  }
  if (combined.length <= SALT_BYTES + IV_BYTES) {
    throw new Error('malformed');
  }

  const salt = new Uint8Array(combined.slice(0, SALT_BYTES));
  const iv = new Uint8Array(combined.slice(SALT_BYTES, SALT_BYTES + IV_BYTES));
  const ciphertext = new Uint8Array(combined.slice(SALT_BYTES + IV_BYTES));

  const key = await deriveAesKey(passphrase, salt, 'decrypt');
  const plaintext = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new TextDecoder().decode(plaintext);
}

export default function AesTextCrypto({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences(
    'aes-text-crypto',
    DEFAULT_PREFERENCES,
  );
  const [input, setInput] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const isEncrypt = preferences.direction === 'encrypt';

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  const handleRun = useCallback(async () => {
    setError(null);
    setOutput('');

    if (!input.trim() || !passphrase) {
      setError(t('toolbox.tools.aesTextCrypto.missingFields'));
      return;
    }
    if (input.length > TOOLBOX_LIMITS.converterChars) {
      setError(
        t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      );
      return;
    }
    if (!isSubtleCryptoAvailable()) {
      setError(t('toolbox.tools.shared.webCryptoUnavailable'));
      return;
    }

    setRunning(true);
    try {
      const result = isEncrypt
        ? await encryptText(passphrase, input)
        : await decryptText(passphrase, input);
      setOutput(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'malformed') {
        setError(t('toolbox.tools.aesTextCrypto.malformedInput'));
      } else {
        setError(t('toolbox.tools.aesTextCrypto.decryptFailed'));
      }
    } finally {
      setRunning(false);
    }
  }, [input, passphrase, isEncrypt, t]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={
            isEncrypt
              ? t('toolbox.tools.aesTextCrypto.plaintextInput')
              : t('toolbox.tools.aesTextCrypto.ciphertextInput')
          }
        >
          <ToolTextArea
            label={
              isEncrypt
                ? t('toolbox.tools.aesTextCrypto.plaintextInput')
                : t('toolbox.tools.aesTextCrypto.ciphertextInput')
            }
            value={input}
            onChange={setInput}
            placeholder={
              isEncrypt
                ? t('toolbox.tools.aesTextCrypto.plaintextPlaceholder')
                : t('toolbox.tools.aesTextCrypto.ciphertextPlaceholder')
            }
            showPaste
            showClear
            rows={6}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        <ToolSection title={t('toolbox.tools.aesTextCrypto.options')}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="aes-passphrase" className="text-sm font-medium">
                {t('toolbox.tools.aesTextCrypto.passphrase')}
              </Label>
              <Input
                id="aes-passphrase"
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder={t('toolbox.tools.aesTextCrypto.passphrasePlaceholder')}
                className="font-mono text-sm"
              />
            </div>
            <ToolOptionGroup>
              <div className="flex items-center gap-2">
                <Label className="text-xs">{t('toolbox.tools.aesTextCrypto.direction')}</Label>
                <Select
                  value={preferences.direction}
                  onValueChange={(value) => {
                    setPreferences({ direction: value });
                    setOutput('');
                    setError(null);
                  }}
                >
                  <SelectTrigger className="w-36 h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="encrypt">
                      {t('toolbox.tools.aesTextCrypto.directionEncrypt')}
                    </SelectItem>
                    <SelectItem value="decrypt">
                      {t('toolbox.tools.aesTextCrypto.directionDecrypt')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </ToolOptionGroup>
          </div>
        </ToolSection>

        <ToolActionRow>
          <Button onClick={() => void handleRun()} size="sm" className="gap-1.5" disabled={running}>
            {isEncrypt ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {running
              ? t('toolbox.tools.aesTextCrypto.running')
              : isEncrypt
                ? t('toolbox.tools.aesTextCrypto.encryptButton')
                : t('toolbox.tools.aesTextCrypto.decryptButton')}
          </Button>
        </ToolActionRow>

        {error && <ToolValidationMessage message={error} />}

        {output && (
          <ToolSection
            title={
              isEncrypt
                ? t('toolbox.tools.aesTextCrypto.ciphertextOutput')
                : t('toolbox.tools.aesTextCrypto.plaintextOutput')
            }
          >
            <ToolOutputBlock value={output} breakAll />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
