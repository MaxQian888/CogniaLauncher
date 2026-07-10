'use client';

import { useCallback, useMemo, useState } from 'react';
import { UAParser } from 'ua-parser-js';
import {
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

const EMPTY_VALUE = '—';

interface FieldRow {
  key: string;
  label: string;
  value: string;
}

interface FieldGroup {
  key: string;
  title: string;
  rows: FieldRow[];
}

export default function UserAgentParser({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const { result, error } = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) return { result: null, error: null as string | null };
    if (trimmed.length > TOOLBOX_LIMITS.converterChars) {
      return {
        result: null,
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }
    return { result: new UAParser(trimmed).getResult(), error: null };
  }, [input, t]);

  const getOutput = useCallback(() => (result ? JSON.stringify(result, null, 2) : ''), [result]);
  useToolIO({ onInject: setInput, getOutput });

  const groups: FieldGroup[] = useMemo(() => {
    if (!result) return [];
    return [
      {
        key: 'browser',
        title: t('toolbox.tools.userAgentParser.groupBrowser'),
        rows: [
          { key: 'name', label: t('toolbox.tools.userAgentParser.fieldName'), value: result.browser.name ?? EMPTY_VALUE },
          { key: 'version', label: t('toolbox.tools.userAgentParser.fieldVersion'), value: result.browser.version ?? EMPTY_VALUE },
        ],
      },
      {
        key: 'engine',
        title: t('toolbox.tools.userAgentParser.groupEngine'),
        rows: [
          { key: 'name', label: t('toolbox.tools.userAgentParser.fieldName'), value: result.engine.name ?? EMPTY_VALUE },
          { key: 'version', label: t('toolbox.tools.userAgentParser.fieldVersion'), value: result.engine.version ?? EMPTY_VALUE },
        ],
      },
      {
        key: 'os',
        title: t('toolbox.tools.userAgentParser.groupOs'),
        rows: [
          { key: 'name', label: t('toolbox.tools.userAgentParser.fieldName'), value: result.os.name ?? EMPTY_VALUE },
          { key: 'version', label: t('toolbox.tools.userAgentParser.fieldVersion'), value: result.os.version ?? EMPTY_VALUE },
        ],
      },
      {
        key: 'device',
        title: t('toolbox.tools.userAgentParser.groupDevice'),
        rows: [
          { key: 'vendor', label: t('toolbox.tools.userAgentParser.vendor'), value: result.device.vendor ?? EMPTY_VALUE },
          { key: 'model', label: t('toolbox.tools.userAgentParser.model'), value: result.device.model ?? EMPTY_VALUE },
          { key: 'type', label: t('toolbox.tools.userAgentParser.deviceType'), value: result.device.type ?? EMPTY_VALUE },
        ],
      },
      {
        key: 'cpu',
        title: t('toolbox.tools.userAgentParser.groupCpu'),
        rows: [
          { key: 'architecture', label: t('toolbox.tools.userAgentParser.architecture'), value: result.cpu.architecture ?? EMPTY_VALUE },
        ],
      },
    ];
  }, [result, t]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.userAgentParser.input')}>
          <ToolTextArea
            label={t('toolbox.tools.userAgentParser.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.userAgentParser.placeholder')}
            showPaste
            showClear
            rows={3}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {groups.map((group) => (
          <ToolSection key={group.key} title={group.title}>
            <div className="space-y-1.5">
              {group.rows.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-sm"
                  data-testid={`ua-${group.key}-${row.key}`}
                >
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="select-all break-all font-mono">{row.value}</span>
                </div>
              ))}
            </div>
          </ToolSection>
        ))}
      </div>
    </div>
  );
}
