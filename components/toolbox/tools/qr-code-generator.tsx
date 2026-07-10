'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ToolSection,
  ToolTextArea,
  ToolActionRow,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';
import { Download } from 'lucide-react';

const DEFAULT_PREFERENCES = {
  level: 'M',
  size: '256',
  margin: '2',
} as const;

const MAX_QR_CHARS = 2_000;

export default function QrCodeGenerator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('qr-code-generator', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  // Which trimmed input the async draw failed for; compared against current input
  // so the flag is self-clearing (derived) without a synchronous setState in the effect.
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const anchorRef = useRef<HTMLAnchorElement>(null);

  const trimmed = input.trim();
  const tooLong = trimmed.length > MAX_QR_CHARS;
  const shouldRender = trimmed.length > 0 && !tooLong;
  const failed = shouldRender && failedFor === trimmed;
  const showOutput = shouldRender && !failed;

  useToolIO({
    onInject: setInput,
    getOutput: () => (showOutput && canvasRef.current ? canvasRef.current.toDataURL('image/png') : ''),
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !shouldRender) return;
    let cancelled = false;
    QRCode.toCanvas(canvas, trimmed, {
      errorCorrectionLevel: preferences.level as 'L' | 'M' | 'Q' | 'H',
      width: Number(preferences.size),
      margin: Number(preferences.margin),
    }).catch(() => {
      if (!cancelled) setFailedFor(trimmed);
    });
    return () => {
      cancelled = true;
    };
  }, [trimmed, shouldRender, preferences.level, preferences.size, preferences.margin]);

  const handleDownload = useCallback(() => {
    const canvas = canvasRef.current;
    if (!showOutput || !canvas || !anchorRef.current) return;
    anchorRef.current.href = canvas.toDataURL('image/png');
    anchorRef.current.download = 'qrcode.png';
    anchorRef.current.click();
  }, [showOutput]);

  const error = tooLong
    ? t('toolbox.tools.qrCodeGenerator.tooLong', { limit: MAX_QR_CHARS.toLocaleString() })
    : failed
      ? t('toolbox.tools.qrCodeGenerator.generateError')
      : null;

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.qrCodeGenerator.input')}>
          <ToolTextArea
            label={t('toolbox.tools.qrCodeGenerator.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.qrCodeGenerator.inputPlaceholder')}
            showPaste
            showClear
            rows={3}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
          <ToolOptionGroup className="mt-3">
            <div className="flex items-center gap-1.5">
              <Label className="text-xs">{t('toolbox.tools.qrCodeGenerator.level')}</Label>
              <Select value={preferences.level} onValueChange={(v) => setPreferences({ level: v })}>
                <SelectTrigger className="h-8 w-20"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="L">L</SelectItem>
                  <SelectItem value="M">M</SelectItem>
                  <SelectItem value="Q">Q</SelectItem>
                  <SelectItem value="H">H</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1.5">
              <Label className="text-xs">{t('toolbox.tools.qrCodeGenerator.size')}</Label>
              <Select value={preferences.size} onValueChange={(v) => setPreferences({ size: v })}>
                <SelectTrigger className="h-8 w-24"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="128">128</SelectItem>
                  <SelectItem value="256">256</SelectItem>
                  <SelectItem value="512">512</SelectItem>
                  <SelectItem value="1024">1024</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1.5">
              <Label className="text-xs">{t('toolbox.tools.qrCodeGenerator.margin')}</Label>
              <Select value={preferences.margin} onValueChange={(v) => setPreferences({ margin: v })}>
                <SelectTrigger className="h-8 w-20"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">0</SelectItem>
                  <SelectItem value="2">2</SelectItem>
                  <SelectItem value="4">4</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </ToolOptionGroup>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection title={t('toolbox.tools.qrCodeGenerator.output')}>
          <div className="flex flex-col items-center gap-3">
            <canvas
              ref={canvasRef}
              className="rounded-md border bg-white"
              style={{ maxWidth: 320, height: 'auto', display: showOutput ? 'block' : 'none' }}
            />
            {!showOutput && (
              <p className="text-xs text-muted-foreground">{t('toolbox.tools.qrCodeGenerator.empty')}</p>
            )}
            {showOutput && (
              <ToolActionRow>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={handleDownload}>
                  <Download className="h-3.5 w-3.5" />
                  {t('toolbox.tools.qrCodeGenerator.download')}
                </Button>
              </ToolActionRow>
            )}
            <a ref={anchorRef} className="hidden" aria-hidden="true" />
          </div>
        </ToolSection>
      </div>
    </div>
  );
}
