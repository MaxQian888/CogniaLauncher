'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  ToolSection,
  ToolTextArea,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function byteSize(text: string): number {
  return new TextEncoder().encode(text).length;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) {
    throw new Error('invalid base64');
  }
  const binary = atob(cleaned);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** Drive a byte payload through a (de)compression transform and collect the result. */
async function pumpThroughStream(
  transform: GenericTransformStream,
  input: Uint8Array,
): Promise<Uint8Array> {
  const writer = transform.writable.getWriter();
  const writePromise = (async () => {
    await writer.write(input);
    await writer.close();
  })();

  const reader = transform.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.length;
    }
  }
  await writePromise;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function gzipCompressToBase64(text: string): Promise<string> {
  const input = new TextEncoder().encode(text);
  const compressed = await pumpThroughStream(new CompressionStream('gzip'), input);
  return bytesToBase64(compressed);
}

async function gzipDecompressFromBase64(base64: string): Promise<string> {
  const bytes = base64ToBytes(base64);
  const decompressed = await pumpThroughStream(new DecompressionStream('gzip'), bytes);
  return new TextDecoder().decode(decompressed);
}

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const DEFAULT_PREFERENCES = {
  direction: 'compress',
} as const;

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function GzipConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('gzip-converter', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  // Async result tagged with the (direction, input) it was computed for, so a stale
  // result self-invalidates when either changes — no synchronous setState in the effect.
  const [result, setResult] = useState<{ key: string; output: string; error: string | null } | null>(null);

  const direction = preferences.direction;
  const isCompress = direction === 'compress';
  const supported =
    typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  const tooLarge = input.length > TOOLBOX_LIMITS.converterChars;
  const key = `${direction}:${input}`;
  const shouldRun = supported && input.length > 0 && !tooLarge;
  const current = result && result.key === key ? result : null;

  useEffect(() => {
    if (!shouldRun) return;
    let cancelled = false;
    (async () => {
      try {
        const output = isCompress
          ? await gzipCompressToBase64(input)
          : await gzipDecompressFromBase64(input);
        if (!cancelled) setResult({ key, output, error: null });
      } catch {
        if (!cancelled) {
          setResult({
            key,
            output: '',
            error: isCompress
              ? t('toolbox.tools.gzipConverter.unsupported')
              : t('toolbox.tools.gzipConverter.invalidBase64'),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, shouldRun, isCompress, input, t]);

  const output = current?.output ?? '';
  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  const error = !supported
    ? t('toolbox.tools.gzipConverter.unsupported')
    : tooLarge
      ? t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        })
      : (current?.error ?? null);

  const bytesFooter = output ? (
    <span className="text-xs text-muted-foreground tabular-nums">
      {t('toolbox.tools.shared.byteMeta', {
        inputSize: byteSize(input),
        outputSize: byteSize(output),
      })}
    </span>
  ) : null;

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.gzipConverter.input')}>
          <ToolTextArea
            label={t('toolbox.tools.gzipConverter.input')}
            value={input}
            onChange={setInput}
            showPaste
            showClear
            rows={8}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
          <ToolOptionGroup className="mt-3">
            <Button
              variant={isCompress ? 'default' : 'outline'}
              size="sm"
              onClick={() => setPreferences({ direction: 'compress' })}
            >
              {t('toolbox.tools.gzipConverter.modeCompress')}
            </Button>
            <Button
              variant={!isCompress ? 'default' : 'outline'}
              size="sm"
              onClick={() => setPreferences({ direction: 'decompress' })}
            >
              {t('toolbox.tools.gzipConverter.modeDecompress')}
            </Button>
          </ToolOptionGroup>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection title={t('toolbox.tools.gzipConverter.output')}>
          <ToolTextArea
            label={t('toolbox.tools.gzipConverter.output')}
            value={output}
            readOnly
            rows={8}
            footer={bytesFooter}
          />
        </ToolSection>
      </div>
    </div>
  );
}
