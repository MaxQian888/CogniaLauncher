'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ToolSection,
  ToolActionRow,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { downloadDataUrl } from '@/lib/toolbox/download';
import type { ToolComponentProps } from '@/types/toolbox';
import { cn } from '@/lib/utils';
import { Upload, Download, ImageDown } from 'lucide-react';

type Format = 'jpeg' | 'webp';

const DEFAULT_PREFERENCES = { quality: 80, format: 'jpeg' as Format };

const FORMAT_EXT: Record<Format, string> = { jpeg: 'jpg', webp: 'webp' };

function canvasEncodingSupported(): boolean {
  return (
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.toBlob === 'function'
  );
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

interface CompressionResult {
  file: File;
  quality: number;
  format: Format;
  url: string;
  size: number;
}

export default function ImageCompressor({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('image-compressor', DEFAULT_PREFERENCES);
  const quality = Number(preferences.quality) || 80;
  const format = (preferences.format === 'webp' ? 'webp' : 'jpeg') as Format;

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [result, setResult] = useState<CompressionResult | null>(null);
  const [errorKind, setErrorKind] = useState<'compressError' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const supported = canvasEncodingSupported();

  // Re-encode whenever the source image or the options change. The pipeline is
  // async (Image load + canvas.toBlob) so results are tagged with the inputs
  // they belong to and render visibility is derived — mirroring the cancellation
  // pattern in image-base64-converter. The visible canvas doubles as the preview.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceFile || !supported) return;
    let cancelled = false;
    const srcUrl = URL.createObjectURL(sourceFile);
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      try {
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setErrorKind('compressError');
          return;
        }
        ctx.drawImage(image, 0, 0);
        const mime = format === 'webp' ? 'image/webp' : 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            if (cancelled) return;
            if (!blob) {
              setErrorKind('compressError');
              return;
            }
            setErrorKind(null);
            setResult({ file: sourceFile, quality, format, url: URL.createObjectURL(blob), size: blob.size });
          },
          mime,
          quality / 100,
        );
      } catch {
        if (!cancelled) setErrorKind('compressError');
      }
    };
    image.onerror = () => {
      if (!cancelled) setErrorKind('compressError');
    };
    image.src = srcUrl;
    return () => {
      cancelled = true;
      URL.revokeObjectURL(srcUrl);
    };
  }, [sourceFile, quality, format, supported]);

  // Revoke the previous compressed-blob URL when it is replaced or on unmount.
  useEffect(() => {
    const url = result?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [result?.url]);

  const handleFile = useCallback((file: File | undefined | null) => {
    if (!file) return;
    setErrorKind(null);
    setResult(null);
    setSourceFile(file);
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      handleFile(event.dataTransfer.files?.[0]);
    },
    [handleFile],
  );

  // Only surface a result matching the current source + options; while a new
  // compression is in flight this is null (self-clearing on option change).
  const activeResult =
    result && result.file === sourceFile && result.quality === quality && result.format === format
      ? result
      : null;

  const handleDownload = useCallback(() => {
    if (!activeResult) return;
    downloadDataUrl(activeResult.url, `compressed.${FORMAT_EXT[activeResult.format]}`);
  }, [activeResult]);

  const originalSize = sourceFile?.size ?? 0;
  const savingsPercent =
    activeResult && originalSize > 0
      ? Math.round((1 - activeResult.size / originalSize) * 100)
      : 0;

  return (
    <div className={className}>
      <div className="space-y-4">
        {!supported && <ToolValidationMessage message={t('toolbox.tools.imageCompressor.unsupported')} />}

        <ToolSection title={t('toolbox.tools.imageCompressor.name')}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{t('toolbox.tools.imageCompressor.quality')}</Label>
                  <Badge variant="outline" className="font-mono tabular-nums">{quality}</Badge>
                </div>
                <Slider
                  value={[quality]}
                  onValueChange={([v]) => setPreferences({ quality: v })}
                  min={10}
                  max={100}
                  step={10}
                  disabled={!supported}
                />
              </div>
              <div className="space-y-2">
                <Label>{t('toolbox.tools.imageCompressor.format')}</Label>
                <Select
                  value={format}
                  onValueChange={(v) => setPreferences({ format: v as Format })}
                  disabled={!supported}
                >
                  <SelectTrigger className="h-8 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="jpeg">JPEG</SelectItem>
                    <SelectItem value="webp">WebP</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              className={cn(
                'flex flex-col items-center justify-center gap-2 rounded-md border border-dashed p-6 text-center transition-colors',
                supported ? 'cursor-pointer hover:border-primary/50 hover:bg-muted/40' : 'opacity-50',
              )}
              onClick={() => supported && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (supported && (e.key === 'Enter' || e.key === ' ')) fileInputRef.current?.click();
              }}
            >
              <ImageDown className="h-6 w-6 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">{t('toolbox.tools.imageCompressor.dropHint')}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={!supported}
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                <Upload className="h-3.5 w-3.5" />
                {t('toolbox.tools.imageCompressor.pickImage')}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </div>
          </div>
        </ToolSection>

        {errorKind && <ToolValidationMessage message={t('toolbox.tools.imageCompressor.compressError')} />}

        <ToolSection title={t('toolbox.tools.imageCompressor.compressedSize')}>
          <div className="space-y-4">
            {activeResult && (
              <>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
                  <span>
                    {t('toolbox.tools.imageCompressor.originalSize')}:{' '}
                    <span className="font-mono tabular-nums">{formatKb(originalSize)}</span>
                  </span>
                  <span>
                    {t('toolbox.tools.imageCompressor.compressedSize')}:{' '}
                    <span className="font-mono tabular-nums">{formatKb(activeResult.size)}</span>
                  </span>
                </div>

                {activeResult.size < originalSize ? (
                  <p className="text-sm font-medium text-green-600 dark:text-green-500">
                    {t('toolbox.tools.imageCompressor.savings', { percent: savingsPercent })}
                  </p>
                ) : (
                  <p className="text-sm font-medium text-amber-600 dark:text-amber-500">
                    {t('toolbox.tools.imageCompressor.larger')}
                  </p>
                )}
              </>
            )}

            <div className="flex flex-col items-center gap-3">
              <canvas
                ref={canvasRef}
                className="max-h-80 rounded-md border"
                style={{ maxWidth: '100%', height: 'auto', display: activeResult ? 'block' : 'none' }}
              />
              {activeResult ? (
                <ToolActionRow>
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={handleDownload}>
                    <Download className="h-3.5 w-3.5" />
                    {t('toolbox.tools.imageCompressor.download')}
                  </Button>
                </ToolActionRow>
              ) : (
                <p className="text-xs text-muted-foreground">{t('toolbox.tools.imageCompressor.dropHint')}</p>
              )}
            </div>
          </div>
        </ToolSection>
      </div>
    </div>
  );
}
