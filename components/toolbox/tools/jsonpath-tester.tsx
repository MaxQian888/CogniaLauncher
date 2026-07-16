'use client';

import { useCallback, useMemo, useState } from 'react';
import { JSONPath } from 'jsonpath-plus';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function JsonpathTester({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [expression, setExpression] = useState('');
  const [documentText, setDocumentText] = useState('');

  const { output, count, error, hasResult } = useMemo(() => {
    const expr = expression.trim();
    if (!expr || !documentText.trim()) {
      return { output: '', count: 0, error: null as string | null, hasResult: false };
    }

    if (documentText.length > TOOLBOX_LIMITS.converterChars) {
      return {
        output: '',
        count: 0,
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
        hasResult: false,
      };
    }

    let json: unknown;
    try {
      json = JSON.parse(documentText);
    } catch {
      return { output: '', count: 0, error: t('toolbox.tools.jsonpathTester.invalidJson'), hasResult: false };
    }

    try {
      const matches = JSONPath({ path: expr, json: json as object, wrap: true }) as unknown[];
      return {
        output: JSON.stringify(matches, null, 2),
        count: matches.length,
        error: null,
        hasResult: true,
      };
    } catch {
      return {
        output: '',
        count: 0,
        error: t('toolbox.tools.jsonpathTester.invalidExpression'),
        hasResult: false,
      };
    }
  }, [expression, documentText, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setDocumentText, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.jsonpathTester.expression')}>
          <div className="space-y-2">
            <Label htmlFor="jsonpath-expression" className="text-sm font-medium">
              {t('toolbox.tools.jsonpathTester.expression')}
            </Label>
            <Input
              id="jsonpath-expression"
              value={expression}
              onChange={(event) => setExpression(event.target.value)}
              placeholder={t('toolbox.tools.jsonpathTester.expressionPlaceholder')}
              className="font-mono text-sm"
            />
          </div>
        </ToolSection>

        <ToolSection title={t('toolbox.tools.jsonpathTester.document')}>
          <ToolTextArea
            label={t('toolbox.tools.jsonpathTester.document')}
            value={documentText}
            onChange={setDocumentText}
            showPaste
            showClear
            rows={10}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {hasResult && (
          <ToolSection title={t('toolbox.tools.jsonpathTester.matches')}>
            {count > 0 ? (
              <ToolTextArea
                label={t('toolbox.tools.jsonpathTester.matchCount', { count })}
                value={output}
                readOnly
                rows={10}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {t('toolbox.tools.jsonpathTester.noMatches')}
              </p>
            )}
          </ToolSection>
        )}
      </div>
    </div>
  );
}
