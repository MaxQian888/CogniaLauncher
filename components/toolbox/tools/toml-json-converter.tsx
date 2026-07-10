'use client';

import { useCallback, useMemo, useState } from 'react';
import { parse, stringify } from 'smol-toml';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const DEFAULT_PREFERENCES = {
  direction: 'tomlToJson',
} as const;

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function TomlJsonConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('toml-json-converter', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  const isTomlToJson = preferences.direction === 'tomlToJson';

  const { output, error } = useMemo(() => {
    if (!input.trim()) return { output: '', error: null as string | null };

    if (input.length > TOOLBOX_LIMITS.converterChars) {
      return {
        output: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }

    try {
      if (isTomlToJson) {
        const parsed = parse(input);
        return { output: JSON.stringify(parsed, null, 2), error: null };
      }
      const parsed = JSON.parse(input);
      return { output: stringify(parsed), error: null };
    } catch (e) {
      return {
        output: '',
        error: (e as Error).message || t('toolbox.tools.tomlJsonConverter.invalidInput'),
      };
    }
  }, [input, isTomlToJson, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={isTomlToJson ? t('toolbox.tools.tomlJsonConverter.inputToml') : t('toolbox.tools.tomlJsonConverter.inputJson')}
        >
          <ToolTextArea
            label={isTomlToJson ? t('toolbox.tools.tomlJsonConverter.inputToml') : t('toolbox.tools.tomlJsonConverter.inputJson')}
            value={input}
            onChange={setInput}
            placeholder={isTomlToJson ? t('toolbox.tools.tomlJsonConverter.placeholderToml') : t('toolbox.tools.tomlJsonConverter.placeholderJson')}
            showPaste
            showClear
            rows={10}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />

          <ToolOptionGroup className="mt-3">
            <Select value={preferences.direction} onValueChange={(value) => setPreferences({ direction: value })}>
              <SelectTrigger className="w-44 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tomlToJson">{t('toolbox.tools.tomlJsonConverter.directionTomlToJson')}</SelectItem>
                <SelectItem value="jsonToToml">{t('toolbox.tools.tomlJsonConverter.directionJsonToToml')}</SelectItem>
              </SelectContent>
            </Select>
          </ToolOptionGroup>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection
          title={isTomlToJson ? t('toolbox.tools.tomlJsonConverter.outputJson') : t('toolbox.tools.tomlJsonConverter.outputToml')}
        >
          <ToolTextArea
            label={isTomlToJson ? t('toolbox.tools.tomlJsonConverter.outputJson') : t('toolbox.tools.tomlJsonConverter.outputToml')}
            value={output}
            readOnly
            rows={10}
          />
        </ToolSection>
      </div>
    </div>
  );
}
