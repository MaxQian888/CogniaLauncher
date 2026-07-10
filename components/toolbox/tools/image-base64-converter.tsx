'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ToolSection,
  ToolTextArea,
  ToolActionRow,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import type { ToolComponentProps } from '@/types/toolbox';
import { Upload, Download } from 'lucide-react';

const DEFAULT_PREFERENCES = { direction: 'toBase64' } as const;

function normalizeDataUri(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) return trimmed;
  return `data:image/png;base64,${trimmed.replace(/\s+/g, '')}`;
}

export default function ImageBase64Converter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('image-base64-converter', DEFAULT_PREFERENCES);
  const direction = preferences.direction;

  // In encode mode the data URI comes from a FileReader (event handler); in decode
  // mode it is derived from the Base64 input. Both feed the same canvas effect.
  const [encodedUri, setEncodedUri] = useState('');
  const [base64Input, setBase64Input] = useState('');
  // Render/failure results tagged with the data URI they belong to, so preview
  // visibility is derived (self-clearing) instead of a synchronous effect setState.
  const [rendered, setRendered] = useState<{ uri: string; w: number; h: number } | null>(null);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const anchorRef = useRef<HTMLAnchorElement>(null);

  const dataUri = direction === 'toBase64' ? encodedUri : normalizeDataUri(base64Input);
  const preview = rendered && rendered.uri === dataUri ? rendered : null;
  const failed = !!dataUri && failedUri === dataUri && !preview;

  useToolIO({
    onInject: (text) => {
      setPreferences({ direction: 'toImage' });
      setBase64Input(text);
    },
    getOutput: () => dataUri,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !dataUri) return;
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d')?.drawImage(image, 0, 0);
      setRendered({ uri: dataUri, w: image.naturalWidth, h: image.naturalHeight });
    };
    image.onerror = () => {
      if (!cancelled) setFailedUri(dataUri);
    };
    image.src = dataUri;
    return () => {
      cancelled = true;
    };
  }, [dataUri]);

  const handleFile = useCallback((file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setEncodedUri(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => setFailedUri('__file__');
    reader.readAsDataURL(file);
  }, []);

  const handleDownload = useCallback(() => {
    if (!dataUri || !anchorRef.current) return;
    anchorRef.current.href = dataUri;
    anchorRef.current.download = 'image';
    anchorRef.current.click();
  }, [dataUri]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.imageBase64Converter.direction')}>
          <Select value={direction} onValueChange={(v) => setPreferences({ direction: v })}>
            <SelectTrigger className="h-8 w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="toBase64">{t('toolbox.tools.imageBase64Converter.toBase64')}</SelectItem>
              <SelectItem value="toImage">{t('toolbox.tools.imageBase64Converter.toImage')}</SelectItem>
            </SelectContent>
          </Select>
        </ToolSection>

        {direction === 'toBase64' ? (
          <ToolSection title={t('toolbox.tools.imageBase64Converter.toBase64')}>
            <ToolActionRow>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" />
                {t('toolbox.tools.imageBase64Converter.selectFile')}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </ToolActionRow>
            {dataUri && (
              <ToolTextArea
                className="mt-3"
                label={t('toolbox.tools.imageBase64Converter.dataUri')}
                value={dataUri}
                readOnly
                rows={5}
              />
            )}
          </ToolSection>
        ) : (
          <ToolSection title={t('toolbox.tools.imageBase64Converter.toImage')}>
            <ToolTextArea
              label={t('toolbox.tools.imageBase64Converter.base64Input')}
              value={base64Input}
              onChange={setBase64Input}
              placeholder={t('toolbox.tools.imageBase64Converter.base64Placeholder')}
              showPaste
              showClear
              rows={5}
            />
          </ToolSection>
        )}

        {failed && <ToolValidationMessage message={t('toolbox.tools.imageBase64Converter.invalid')} />}

        <ToolSection title={t('toolbox.tools.imageBase64Converter.preview')}>
          <div className="flex flex-col items-center gap-3">
            <canvas
              ref={canvasRef}
              className="max-h-80 rounded-md border bg-[repeating-conic-gradient(#e5e5e5_0_25%,transparent_0_50%)] bg-[length:16px_16px]"
              style={{ maxWidth: '100%', height: 'auto', display: preview ? 'block' : 'none' }}
            />
            {preview ? (
              <ToolActionRow
                rightSlot={
                  <span className="text-xs text-muted-foreground font-mono">
                    {preview.w} × {preview.h}
                  </span>
                }
              >
                <Button size="sm" variant="outline" className="gap-1.5" onClick={handleDownload}>
                  <Download className="h-3.5 w-3.5" />
                  {t('toolbox.tools.imageBase64Converter.download')}
                </Button>
              </ToolActionRow>
            ) : (
              <p className="text-xs text-muted-foreground">{t('toolbox.tools.imageBase64Converter.empty')}</p>
            )}
            <a ref={anchorRef} className="hidden" aria-hidden="true" />
          </div>
        </ToolSection>
      </div>
    </div>
  );
}
