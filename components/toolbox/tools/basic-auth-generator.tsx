'use client';

import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ToolSection,
  ToolOutputBlock,
  ToolActionRow,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { ArrowDownUp } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function decodeBase64ToUtf8(base64: string): string {
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

const DEFAULT_PREFERENCES = {
  mode: 'encode',
} as const;

export default function BasicAuthGenerator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('basic-auth-generator', DEFAULT_PREFERENCES);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const isEncoding = preferences.mode === 'encode';

  const encoded = useMemo(() => {
    if (!username && !password) return { header: '', token: '' };
    const token = encodeUtf8ToBase64(`${username}:${password}`);
    return { header: `Basic ${token}`, token };
  }, [username, password]);

  const decoded = useMemo(() => {
    const trimmed = tokenInput.trim();
    if (!trimmed) return { credentials: '', error: null as string | null };
    const raw = trimmed.replace(/^Basic\s+/i, '');
    try {
      const text = decodeBase64ToUtf8(raw);
      if (!text.includes(':')) {
        return { credentials: '', error: t('toolbox.tools.basicAuthGenerator.invalidToken') };
      }
      return { credentials: text, error: null };
    } catch {
      return { credentials: '', error: t('toolbox.tools.basicAuthGenerator.invalidToken') };
    }
  }, [tokenInput, t]);

  const getOutput = useCallback(
    () => (isEncoding ? encoded.header : decoded.credentials),
    [isEncoding, encoded.header, decoded.credentials],
  );
  useToolIO({ onInject: setTokenInput, getOutput });

  const toggleMode = useCallback(() => {
    setPreferences({ mode: isEncoding ? 'decode' : 'encode' });
  }, [isEncoding, setPreferences]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolActionRow
          rightSlot={
            <Badge variant="secondary">
              {isEncoding
                ? t('toolbox.tools.basicAuthGenerator.modeEncode')
                : t('toolbox.tools.basicAuthGenerator.modeDecode')}
            </Badge>
          }
        >
          <Button variant="outline" size="sm" className="gap-1.5" onClick={toggleMode}>
            <ArrowDownUp className="h-3.5 w-3.5" />
            {t('toolbox.tools.basicAuthGenerator.toggleMode')}
          </Button>
        </ToolActionRow>

        {isEncoding ? (
          <ToolSection title={t('toolbox.tools.basicAuthGenerator.credentials')}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="basic-auth-username" className="text-sm">
                  {t('toolbox.tools.basicAuthGenerator.username')}
                </Label>
                <Input
                  id="basic-auth-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('toolbox.tools.basicAuthGenerator.usernamePlaceholder')}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="basic-auth-password" className="text-sm">
                  {t('toolbox.tools.basicAuthGenerator.password')}
                </Label>
                <Input
                  id="basic-auth-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('toolbox.tools.basicAuthGenerator.passwordPlaceholder')}
                />
              </div>
            </div>
          </ToolSection>
        ) : (
          <ToolSection title={t('toolbox.tools.basicAuthGenerator.tokenInput')}>
            <div className="space-y-1.5">
              <Label htmlFor="basic-auth-token" className="text-sm">
                {t('toolbox.tools.basicAuthGenerator.tokenInput')}
              </Label>
              <Input
                id="basic-auth-token"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder={t('toolbox.tools.basicAuthGenerator.tokenPlaceholder')}
                className="font-mono"
              />
            </div>
          </ToolSection>
        )}

        {!isEncoding && decoded.error && <ToolValidationMessage message={decoded.error} />}

        {isEncoding && encoded.header && (
          <ToolSection title={t('toolbox.tools.basicAuthGenerator.output')}>
            <div className="space-y-3">
              <ToolOutputBlock
                label={t('toolbox.tools.basicAuthGenerator.headerLabel')}
                value={encoded.header}
                breakAll
              />
              <ToolOutputBlock
                label={t('toolbox.tools.basicAuthGenerator.tokenLabel')}
                value={encoded.token}
                breakAll
              />
            </div>
          </ToolSection>
        )}

        {!isEncoding && decoded.credentials && (
          <ToolSection title={t('toolbox.tools.basicAuthGenerator.output')}>
            <ToolOutputBlock
              label={t('toolbox.tools.basicAuthGenerator.credentialsLabel')}
              value={decoded.credentials}
              breakAll
            />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
