'use client';

import { useCallback, useMemo, useState } from 'react';
import diff, { type Difference } from 'microdiff';
import { Badge } from '@/components/ui/badge';
import {
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { cn } from '@/lib/utils';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function preview(value: unknown): string {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return 'undefined';
  return serialized.length > 120 ? `${serialized.slice(0, 120)}…` : serialized;
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function JsonDiff({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');

  const result = useMemo(() => {
    if (left.length > TOOLBOX_LIMITS.jsonChars || right.length > TOOLBOX_LIMITS.jsonChars) {
      return {
        tooLarge: true as const,
        leftError: false,
        rightError: false,
        differences: null as Difference[] | null,
      };
    }
    if (!left.trim() || !right.trim()) {
      return { tooLarge: false, leftError: false, rightError: false, differences: null };
    }

    let leftParsed: unknown;
    let rightParsed: unknown;
    let leftError = false;
    let rightError = false;
    try {
      leftParsed = JSON.parse(left);
    } catch {
      leftError = true;
    }
    try {
      rightParsed = JSON.parse(right);
    } catch {
      rightError = true;
    }
    if (leftError || rightError) {
      return { tooLarge: false, leftError, rightError, differences: null };
    }
    return {
      tooLarge: false,
      leftError,
      rightError,
      differences: diff(
        leftParsed as Record<string, unknown> | unknown[],
        rightParsed as Record<string, unknown> | unknown[],
      ),
    };
  }, [left, right]);

  const { differences } = result;

  const getOutput = useCallback(
    () => (differences ? JSON.stringify(differences, null, 2) : ''),
    [differences],
  );
  useToolIO({ onInject: setLeft, getOutput });

  const changeLabel = useCallback(
    (type: Difference['type']) => {
      if (type === 'CREATE') return t('toolbox.tools.jsonDiff.changeCreate');
      if (type === 'REMOVE') return t('toolbox.tools.jsonDiff.changeRemove');
      return t('toolbox.tools.jsonDiff.changeChange');
    },
    [t],
  );

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.jsonDiff.name')} description={t('toolbox.tools.jsonDiff.desc')}>
          <div className="grid gap-4 md:grid-cols-2">
            <ToolTextArea
              label={t('toolbox.tools.jsonDiff.left')}
              value={left}
              onChange={setLeft}
              showPaste
              showClear
              rows={10}
              maxLength={TOOLBOX_LIMITS.jsonChars}
            />
            <ToolTextArea
              label={t('toolbox.tools.jsonDiff.right')}
              value={right}
              onChange={setRight}
              showPaste
              showClear
              rows={10}
              maxLength={TOOLBOX_LIMITS.jsonChars}
            />
          </div>
        </ToolSection>

        {result.tooLarge && (
          <ToolValidationMessage
            message={t('toolbox.tools.shared.inputTooLarge', {
              limit: TOOLBOX_LIMITS.jsonChars.toLocaleString(),
            })}
          />
        )}
        {result.leftError && <ToolValidationMessage message={t('toolbox.tools.jsonDiff.invalidLeft')} />}
        {result.rightError && <ToolValidationMessage message={t('toolbox.tools.jsonDiff.invalidRight')} />}

        {differences && (
          <ToolSection title={t('toolbox.tools.jsonDiff.differences')}>
            {differences.length === 0 ? (
              <ToolValidationMessage tone="info" message={t('toolbox.tools.jsonDiff.noDifferences')} />
            ) : (
              <ul className="space-y-2">
                {differences.map((difference, index) => {
                  const pathText = difference.path.length ? difference.path.map(String).join('.') : '$';
                  return (
                    <li
                      key={`${difference.type}-${pathText}-${index}`}
                      className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs"
                    >
                      <Badge
                        variant="secondary"
                        className={cn(
                          difference.type === 'CREATE' && 'bg-green-500/10 text-green-600 dark:text-green-400',
                          difference.type === 'REMOVE' && 'bg-red-500/10 text-red-600 dark:text-red-400',
                          difference.type === 'CHANGE' && 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                        )}
                      >
                        {changeLabel(difference.type)}
                      </Badge>
                      <span className="text-muted-foreground">{t('toolbox.tools.jsonDiff.pathLabel')}</span>
                      <code className="font-mono text-foreground">{pathText}</code>
                      <span className="flex flex-wrap items-center gap-1 font-mono">
                        {difference.type !== 'CREATE' && (
                          <span className="text-red-600 line-through dark:text-red-400 break-all">
                            {preview(difference.oldValue)}
                          </span>
                        )}
                        {difference.type === 'CHANGE' && <span className="text-muted-foreground">→</span>}
                        {difference.type !== 'REMOVE' && (
                          <span className="text-green-600 dark:text-green-400 break-all">
                            {preview(difference.value)}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </ToolSection>
        )}
      </div>
    </div>
  );
}
