'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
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
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { KeyRound } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

const MODULUS_OPTIONS = [2048, 3072, 4096] as const;
const PEM_LINE_LENGTH = 64;

const DEFAULT_PREFERENCES = {
  modulusBits: 2048,
  usage: 'signing',
} as const;

function isSubtleCryptoAvailable(): boolean {
  return (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.subtle !== 'undefined'
  );
}

function bufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  new Uint8Array(buffer).forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function wrapPem(base64: string, label: string): string {
  const lines: string[] = [];
  for (let i = 0; i < base64.length; i += PEM_LINE_LENGTH) {
    lines.push(base64.slice(i, i + PEM_LINE_LENGTH));
  }
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

async function generateRsaKeyPair(
  modulusLength: number,
  usage: 'signing' | 'encryption',
): Promise<{ publicPem: string; privatePem: string }> {
  const algorithm =
    usage === 'signing'
      ? { name: 'RSASSA-PKCS1-v1_5', modulusLength, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }
      : { name: 'RSA-OAEP', modulusLength, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  const keyUsages: KeyUsage[] = usage === 'signing' ? ['sign', 'verify'] : ['encrypt', 'decrypt'];

  const keyPair = await globalThis.crypto.subtle.generateKey(algorithm, true, keyUsages);
  const [spki, pkcs8] = await Promise.all([
    globalThis.crypto.subtle.exportKey('spki', keyPair.publicKey),
    globalThis.crypto.subtle.exportKey('pkcs8', keyPair.privateKey),
  ]);

  return {
    publicPem: wrapPem(bufferToBase64(spki), 'PUBLIC KEY'),
    privatePem: wrapPem(bufferToBase64(pkcs8), 'PRIVATE KEY'),
  };
}

export default function RsaKeypairGenerator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences(
    'rsa-keypair-generator',
    DEFAULT_PREFERENCES,
  );
  const [publicPem, setPublicPem] = useState('');
  const [privatePem, setPrivatePem] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const getOutput = useCallback(
    () => (publicPem && privatePem ? `${publicPem}\n${privatePem}` : ''),
    [publicPem, privatePem],
  );
  useToolIO({ getOutput });

  const handleGenerate = useCallback(async () => {
    setError(null);
    if (!isSubtleCryptoAvailable()) {
      setError(t('toolbox.tools.shared.webCryptoUnavailable'));
      return;
    }

    setGenerating(true);
    setPublicPem('');
    setPrivatePem('');
    try {
      const usage = preferences.usage === 'encryption' ? 'encryption' : 'signing';
      const { publicPem: nextPublic, privatePem: nextPrivate } = await generateRsaKeyPair(
        preferences.modulusBits,
        usage,
      );
      setPublicPem(nextPublic);
      setPrivatePem(nextPrivate);
    } catch {
      setError(t('toolbox.tools.rsaKeypairGenerator.generateFailed'));
    } finally {
      setGenerating(false);
    }
  }, [preferences.modulusBits, preferences.usage, t]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.rsaKeypairGenerator.options')}>
          <ToolOptionGroup>
            <div className="flex items-center gap-2">
              <Label className="text-xs">{t('toolbox.tools.rsaKeypairGenerator.modulusBits')}</Label>
              <Select
                value={String(preferences.modulusBits)}
                onValueChange={(value) => setPreferences({ modulusBits: Number(value) })}
              >
                <SelectTrigger className="w-28 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODULUS_OPTIONS.map((bits) => (
                    <SelectItem key={bits} value={String(bits)}>
                      {bits}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs">{t('toolbox.tools.rsaKeypairGenerator.usage')}</Label>
              <Select
                value={preferences.usage}
                onValueChange={(value) => setPreferences({ usage: value })}
              >
                <SelectTrigger className="w-40 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="signing">
                    {t('toolbox.tools.rsaKeypairGenerator.usageSigning')}
                  </SelectItem>
                  <SelectItem value="encryption">
                    {t('toolbox.tools.rsaKeypairGenerator.usageEncryption')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </ToolOptionGroup>
        </ToolSection>

        <ToolActionRow>
          <Button onClick={() => void handleGenerate()} size="sm" className="gap-1.5" disabled={generating}>
            <KeyRound className="h-3.5 w-3.5" />
            {generating
              ? t('toolbox.tools.rsaKeypairGenerator.generating')
              : t('toolbox.tools.rsaKeypairGenerator.generate')}
          </Button>
        </ToolActionRow>

        {error && <ToolValidationMessage message={error} />}

        {publicPem && (
          <ToolSection title={t('toolbox.tools.rsaKeypairGenerator.publicKey')}>
            <ToolOutputBlock value={publicPem} breakAll />
          </ToolSection>
        )}

        {privatePem && (
          <ToolSection title={t('toolbox.tools.rsaKeypairGenerator.privateKey')}>
            <ToolOutputBlock value={privatePem} breakAll />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
