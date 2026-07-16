'use client';

import { useCallback, useMemo, useState } from 'react';
import { jsonSchemaToZod, type JsonSchema } from 'json-schema-to-zod';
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
/*  Component                                                                   */
/* -------------------------------------------------------------------------- */

export default function JsonSchemaToZod({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const { output, error } = useMemo(() => {
    if (!input.trim()) return { output: '', error: null as string | null };

    if (input.length > TOOLBOX_LIMITS.jsonChars) {
      return {
        output: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.jsonChars.toLocaleString(),
        }),
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch {
      return { output: '', error: t('toolbox.tools.jsonSchemaToZod.invalidSchema') };
    }

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { output: '', error: t('toolbox.tools.jsonSchemaToZod.invalidSchema') };
    }

    try {
      const code = jsonSchemaToZod(parsed as JsonSchema, { module: 'esm', name: 'schema' });
      return { output: code, error: null };
    } catch (e) {
      return {
        output: '',
        error: t('toolbox.tools.jsonSchemaToZod.convertError', {
          error: (e as Error).message,
        }),
      };
    }
  }, [input, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.jsonSchemaToZod.schema')}>
          <ToolTextArea
            label={t('toolbox.tools.jsonSchemaToZod.schema')}
            value={input}
            onChange={setInput}
            showPaste
            showClear
            rows={12}
            maxLength={TOOLBOX_LIMITS.jsonChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection title={t('toolbox.tools.jsonSchemaToZod.output')}>
          <ToolTextArea
            label={t('toolbox.tools.jsonSchemaToZod.output')}
            value={output}
            readOnly
            rows={12}
          />
        </ToolSection>
      </div>
    </div>
  );
}
