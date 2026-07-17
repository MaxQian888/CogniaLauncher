'use client';

import { useCallback, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Button } from '@/components/ui/button';
import {
  ToolSection,
  ToolActionRow,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useCopyToClipboard } from '@/hooks/shared/use-clipboard';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import type { ToolComponentProps } from '@/types/toolbox';
import { cn } from '@/lib/utils';
import { Upload, ClipboardPaste, ScanLine } from 'lucide-react';

type DecodeStatus = 'idle' | 'notFound' | 'error';

export default function QrScanner({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { pasteImage } = useCopyToClipboard();
  const [decoded, setDecoded] = useState<string | null>(null);
  const [status, setStatus] = useState<DecodeStatus>('idle');
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Monotonic token so a slow decode from a superseded image can't clobber a
  // newer result.
  const runIdRef = useRef(0);

  const getOutput = useCallback(() => decoded ?? '', [decoded]);
  useToolIO({ getOutput });

  const decodeFromUrl = useCallback((url: string) => {
    const runId = ++runIdRef.current;
    const image = new Image();
    const finish = () => URL.revokeObjectURL(url);
    image.onload = () => {
      if (runId !== runIdRef.current) {
        finish();
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setDecoded(null);
          setStatus('error');
          return;
        }
        ctx.drawImage(image, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = jsQR(imageData.data, imageData.width, imageData.height);
        if (result && result.data) {
          setDecoded(result.data);
          setStatus('idle');
        } else {
          setDecoded(null);
          setStatus('notFound');
        }
      } catch {
        setDecoded(null);
        setStatus('error');
      } finally {
        finish();
      }
    };
    image.onerror = () => {
      if (runId === runIdRef.current) {
        setDecoded(null);
        setStatus('error');
      }
      finish();
    };
    image.src = url;
  }, []);

  const handleFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      decodeFromUrl(URL.createObjectURL(file));
    },
    [decodeFromUrl],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      handleFile(event.dataTransfer.files?.[0]);
    },
    [handleFile],
  );

  const handlePaste = useCallback(async () => {
    try {
      const bytes = await pasteImage();
      if (!bytes) {
        setDecoded(null);
        setStatus('error');
        return;
      }
      // Copy into a fresh Uint8Array so the backing buffer is a plain
      // ArrayBuffer (BlobPart rejects ArrayBufferLike-backed views).
      const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' });
      decodeFromUrl(URL.createObjectURL(blob));
    } catch {
      setDecoded(null);
      setStatus('error');
    }
  }, [pasteImage, decodeFromUrl]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.qrScanner.name')}>
          <div className="space-y-4">
            <ToolActionRow>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" />
                {t('toolbox.tools.qrScanner.pickImage')}
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={handlePaste}>
                <ClipboardPaste className="h-3.5 w-3.5" />
                {t('toolbox.tools.qrScanner.pasteImage')}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </ToolActionRow>

            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              className={cn(
                'flex flex-col items-center justify-center gap-2 rounded-md border border-dashed p-6 text-center',
                'cursor-pointer transition-colors hover:border-primary/50 hover:bg-muted/40',
              )}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
            >
              <ScanLine className="h-6 w-6 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">{t('toolbox.tools.qrScanner.dropHint')}</p>
            </div>
          </div>
        </ToolSection>

        {status === 'error' && <ToolValidationMessage message={t('toolbox.tools.qrScanner.decodeError')} />}
        {status === 'notFound' && (
          <ToolValidationMessage tone="info" message={t('toolbox.tools.qrScanner.noQrFound')} />
        )}

        {decoded !== null && (
          <ToolSection title={t('toolbox.tools.qrScanner.result')}>
            <ToolTextArea
              label={t('toolbox.tools.qrScanner.result')}
              value={decoded}
              readOnly
              rows={4}
            />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
