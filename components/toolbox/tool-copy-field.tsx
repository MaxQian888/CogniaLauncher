'use client';

import { useCallback } from 'react';
import { Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/components/providers/locale-provider';
import { useCopyToClipboard } from '@/hooks/shared/use-clipboard';
import { cn } from '@/lib/utils';

interface ToolCopyFieldProps {
  /** The discrete value shown and copied. */
  value: string;
  /** Optional leading label (e.g. algorithm/format name). */
  label?: React.ReactNode;
  /** Render the value in a monospace face (default true). */
  mono?: boolean;
  className?: string;
  'data-testid'?: string;
}

/**
 * A standard copyable value row: label + value + copy button with
 * transient "copied" feedback and recoverable clipboard-error text.
 * Use for discrete results (hash digests, UUIDs, color codes,
 * timestamps) — for large text blocks use `ToolOutputBlock`.
 */
export function ToolCopyField({
  value,
  label,
  mono = true,
  className,
  'data-testid': dataTestId,
}: ToolCopyFieldProps) {
  const { t } = useLocale();
  const { copied, error, copy } = useCopyToClipboard();

  const handleCopy = useCallback(() => {
    void copy(value);
  }, [copy, value]);

  return (
    <div className={cn('space-y-1', className)} data-testid={dataTestId}>
      <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-2 py-1.5">
        {label != null && (
          <span className="shrink-0 text-xs font-medium text-muted-foreground">{label}</span>
        )}
        <span className={cn('min-w-0 flex-1 truncate text-sm', mono && 'font-mono')} title={value}>
          {value}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 gap-1 px-2 text-xs"
          onClick={handleCopy}
          disabled={!value}
        >
          {copied ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
          {copied ? t('toolbox.actions.copied') : t('toolbox.actions.copy')}
        </Button>
      </div>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
