'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ToolSection,
  ToolTextArea,
  ToolActionRow,
  ToolOutputBlock,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import {
  isTauri,
  toolboxDecodeCertificate,
  toolboxReadFileForTool,
  toolboxResolvePath,
} from '@/lib/tauri';
import type { CertificateInfo, ToolComponentProps } from '@/types/toolbox';
import { FileUp, ScanLine, Loader2 } from 'lucide-react';

export default function CertificateDecoder({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');
  const [info, setInfo] = useState<CertificateInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useToolIO({ onInject: setInput, getOutput: () => (info ? JSON.stringify(info, null, 2) : '') });

  const handleDecode = useCallback(async () => {
    if (!input.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const result = await toolboxDecodeCertificate(input);
      setInfo(result);
    } catch (e) {
      setInfo(null);
      setError(typeof e === 'string' ? e : t('toolbox.tools.certificateDecoder.errorInvalid'));
    } finally {
      setBusy(false);
    }
  }, [input, t]);

  const handleLoadFile = useCallback(async () => {
    if (!isTauri()) return;
    setError(null);
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        multiple: false,
        filters: [{ name: 'Certificate', extensions: ['pem', 'crt', 'cer', 'der', 'cert'] }],
      });
      if (typeof selected !== 'string') return;
      const resolved = await toolboxResolvePath(selected);
      const content = await toolboxReadFileForTool(resolved, TOOLBOX_LIMITS.converterChars);
      setInput(content);
    } catch (e) {
      setError(typeof e === 'string' ? e : t('toolbox.tools.certificateDecoder.loadError'));
    }
  }, [t]);

  const rows: Array<{ label: string; value: string }> = info
    ? [
        { label: t('toolbox.tools.certificateDecoder.subject'), value: info.subject },
        { label: t('toolbox.tools.certificateDecoder.issuer'), value: info.issuer },
        { label: t('toolbox.tools.certificateDecoder.serialNumber'), value: info.serialNumber },
        { label: t('toolbox.tools.certificateDecoder.version'), value: `v${info.version + 1}` },
        { label: t('toolbox.tools.certificateDecoder.notBefore'), value: info.notBefore },
        { label: t('toolbox.tools.certificateDecoder.notAfter'), value: info.notAfter },
        {
          label: t('toolbox.tools.certificateDecoder.signatureAlgorithm'),
          value: info.signatureAlgorithm,
        },
        {
          label: t('toolbox.tools.certificateDecoder.publicKey'),
          value: info.publicKeyBits
            ? `${info.publicKeyAlgorithm} (${info.publicKeyBits} ${t('toolbox.tools.certificateDecoder.bits')})`
            : info.publicKeyAlgorithm,
        },
      ]
    : [];

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.certificateDecoder.input')}>
          <ToolTextArea
            label={t('toolbox.tools.certificateDecoder.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.certificateDecoder.inputPlaceholder')}
            showPaste
            showClear
            rows={8}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
          <ToolActionRow className="mt-3">
            <Button size="sm" className="gap-1.5" onClick={handleDecode} disabled={busy || !input.trim()}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanLine className="h-3.5 w-3.5" />}
              {t('toolbox.tools.certificateDecoder.decode')}
            </Button>
            {isTauri() && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={handleLoadFile}>
                <FileUp className="h-3.5 w-3.5" />
                {t('toolbox.tools.certificateDecoder.loadFile')}
              </Button>
            )}
          </ToolActionRow>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {info && (
          <ToolSection
            title={t('toolbox.tools.certificateDecoder.resultTitle')}
            headerRight={
              <Badge variant={info.isExpired ? 'destructive' : 'secondary'}>
                {info.isExpired
                  ? t('toolbox.tools.certificateDecoder.expired')
                  : t('toolbox.tools.certificateDecoder.valid')}
              </Badge>
            }
          >
            <div className="space-y-3">
              <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[max-content_1fr]">
                {rows.map((row) => (
                  <div key={row.label} className="contents">
                    <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                    <dd className="text-xs font-mono break-all">{row.value}</dd>
                  </div>
                ))}
              </dl>

              <div className="flex flex-wrap gap-1.5">
                {info.isSelfSigned && (
                  <Badge variant="outline">{t('toolbox.tools.certificateDecoder.selfSigned')}</Badge>
                )}
                {info.keyUsage.map((usage) => (
                  <Badge key={usage} variant="outline">
                    {usage}
                  </Badge>
                ))}
              </div>

              {info.subjectAltNames.length > 0 && (
                <ToolOutputBlock
                  label={t('toolbox.tools.certificateDecoder.subjectAltNames')}
                  value={info.subjectAltNames.join('\n')}
                  breakAll
                />
              )}

              <ToolOutputBlock
                label={`${t('toolbox.tools.certificateDecoder.fingerprint')} (SHA-1)`}
                value={info.fingerprintSha1}
                breakAll
              />
              <ToolOutputBlock
                label={`${t('toolbox.tools.certificateDecoder.fingerprint')} (SHA-256)`}
                value={info.fingerprintSha256}
                breakAll
              />
            </div>
          </ToolSection>
        )}
      </div>
    </div>
  );
}
