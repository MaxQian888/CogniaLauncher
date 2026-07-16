'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  ToolSection,
  ToolTextArea,
  ToolOptionGroup,
  ToolActionRow,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { ToolCopyField } from '@/components/toolbox/tool-copy-field';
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
import { KeyRound } from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { supportsSubtleDigest } from '@/lib/toolbox/browser-api';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const HMAC_HASHES: Record<string, string> = {
  HS256: 'SHA-256',
  HS384: 'SHA-384',
  HS512: 'SHA-512',
};

const ALGORITHMS = ['HS256', 'HS384', 'HS512', 'RS256', 'ES256'] as const;

const DEFAULT_PREFERENCES = {
  algorithm: 'HS256',
} as const;

/* -------------------------------------------------------------------------- */
/*  base64url helpers                                                          */
/* -------------------------------------------------------------------------- */

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlFromString(value: string): string {
  return base64UrlEncode(new TextEncoder().encode(value));
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const body = pem
    .replace(/-----BEGIN [^-]+-----/, '')
    .replace(/-----END [^-]+-----/, '')
    .replace(/\s+/g, '');
  if (!body) throw new Error('empty key');
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function JwtSigner({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('jwt-signer', DEFAULT_PREFERENCES);
  const [payload, setPayload] = useState('');
  const [secret, setSecret] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);

  const algorithm = preferences.algorithm;
  const isHmac = algorithm in HMAC_HASHES;
  const cryptoAvailable = useMemo(() => supportsSubtleDigest(), []);

  const handleSign = useCallback(async () => {
    setToken('');
    setError(null);

    if (!supportsSubtleDigest()) {
      setError(t('toolbox.tools.shared.webCryptoUnavailable'));
      return;
    }

    let payloadObject: unknown;
    try {
      payloadObject = JSON.parse(payload);
    } catch {
      setError(t('toolbox.tools.jwtSigner.invalidPayload'));
      return;
    }

    const header = { alg: algorithm, typ: 'JWT' };
    const signingInput = `${base64UrlFromString(JSON.stringify(header))}.${base64UrlFromString(
      JSON.stringify(payloadObject),
    )}`;
    const encoder = new TextEncoder();

    try {
      let signature: ArrayBuffer;
      if (isHmac) {
        if (!secret) {
          setError(t('toolbox.tools.jwtSigner.secretRequired'));
          return;
        }
        const key = await globalThis.crypto.subtle.importKey(
          'raw',
          encoder.encode(secret),
          { name: 'HMAC', hash: HMAC_HASHES[algorithm] },
          false,
          ['sign'],
        );
        signature = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
      } else {
        let keyData: ArrayBuffer;
        try {
          keyData = pemToArrayBuffer(privateKey);
        } catch {
          setError(t('toolbox.tools.jwtSigner.keyRequired'));
          return;
        }
        if (algorithm === 'RS256') {
          const key = await globalThis.crypto.subtle.importKey(
            'pkcs8',
            keyData,
            { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
            false,
            ['sign'],
          );
          signature = await globalThis.crypto.subtle.sign(
            { name: 'RSASSA-PKCS1-v1_5' },
            key,
            encoder.encode(signingInput),
          );
        } else {
          const key = await globalThis.crypto.subtle.importKey(
            'pkcs8',
            keyData,
            { name: 'ECDSA', namedCurve: 'P-256' },
            false,
            ['sign'],
          );
          signature = await globalThis.crypto.subtle.sign(
            { name: 'ECDSA', hash: 'SHA-256' },
            key,
            encoder.encode(signingInput),
          );
        }
      }
      setToken(`${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`);
    } catch (err) {
      setError(
        t('toolbox.tools.jwtSigner.signError', {
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }, [algorithm, isHmac, payload, privateKey, secret, t]);

  const getOutput = useCallback(() => token, [token]);
  useToolIO({ onInject: setPayload, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.jwtSigner.name')} description={t('toolbox.tools.jwtSigner.desc')}>
          <ToolTextArea
            label={t('toolbox.tools.jwtSigner.payload')}
            value={payload}
            onChange={setPayload}
            placeholder={'{\n  "sub": "1234567890",\n  "name": "Ada"\n}'}
            showPaste
            showClear
            rows={8}
            maxLength={TOOLBOX_LIMITS.jsonChars}
          />
        </ToolSection>

        <ToolSection title={t('toolbox.tools.jwtSigner.algorithm')}>
          <div className="space-y-3">
            <ToolOptionGroup>
              <Select value={algorithm} onValueChange={(value) => setPreferences({ algorithm: value })}>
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
            </ToolOptionGroup>

            {isHmac ? (
              <div className="space-y-1.5">
                <Label htmlFor="jwt-secret" className="text-sm font-medium">
                  {t('toolbox.tools.jwtSigner.secret')}
                </Label>
                <Input
                  id="jwt-secret"
                  value={secret}
                  onChange={(event) => setSecret(event.target.value)}
                  placeholder={t('toolbox.tools.jwtSigner.secretPlaceholder')}
                  className="font-mono text-sm"
                />
              </div>
            ) : (
              <ToolTextArea
                label={t('toolbox.tools.jwtSigner.privateKey')}
                value={privateKey}
                onChange={setPrivateKey}
                placeholder={t('toolbox.tools.jwtSigner.privateKeyPlaceholder')}
                showPaste
                showClear
                rows={6}
              />
            )}

            <ToolActionRow>
              <Button size="sm" className="gap-1.5" onClick={handleSign} disabled={!cryptoAvailable}>
                <KeyRound className="h-3.5 w-3.5" />
                {t('toolbox.tools.jwtSigner.sign')}
              </Button>
            </ToolActionRow>
          </div>
        </ToolSection>

        {!cryptoAvailable && (
          <ToolValidationMessage message={t('toolbox.tools.shared.webCryptoUnavailable')} />
        )}
        {error && <ToolValidationMessage message={error} />}

        {token && (
          <ToolSection title={t('toolbox.tools.jwtSigner.token')}>
            <ToolCopyField value={token} label={algorithm} />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
