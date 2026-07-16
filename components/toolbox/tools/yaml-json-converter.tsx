'use client';

import { useCallback, useMemo, useState } from 'react';
import yaml from 'js-yaml';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import {
  ToolSection,
  ToolTextArea,
  ToolActionRow,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { downloadTextFile } from '@/lib/toolbox/download';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { Download } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const DEFAULT_PREFERENCES = {
  direction: 'yamlToJson',
  indent: '2',
} as const;

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function YamlJsonConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('yaml-json-converter', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  const isYamlToJson = preferences.direction === 'yamlToJson';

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

    const indentSize = Number(preferences.indent);
    try {
      if (isYamlToJson) {
        const parsed = yaml.load(input);
        return { output: JSON.stringify(parsed, null, indentSize) ?? '', error: null };
      }
      const parsed = JSON.parse(input);
      return { output: yaml.dump(parsed, { indent: indentSize }), error: null };
    } catch (e) {
      return {
        output: '',
        error: (e as Error).message || t('toolbox.tools.yamlJsonConverter.invalidInput'),
      };
    }
  }, [input, isYamlToJson, preferences.indent, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  const handleDownload = useCallback(async () => {
    if (!output) return;
    if (isYamlToJson) {
      await downloadTextFile(output, 'converted.json', {
        mimeType: 'application/json',
        filterName: 'JSON',
        filterExtensions: ['json'],
      });
    } else {
      await downloadTextFile(output, 'converted.yaml', {
        mimeType: 'text/yaml',
        filterName: 'YAML',
        filterExtensions: ['yaml', 'yml'],
      });
    }
  }, [output, isYamlToJson]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={isYamlToJson ? t('toolbox.tools.yamlJsonConverter.inputYaml') : t('toolbox.tools.yamlJsonConverter.inputJson')}
        >
          <ToolTextArea
            label={isYamlToJson ? t('toolbox.tools.yamlJsonConverter.inputYaml') : t('toolbox.tools.yamlJsonConverter.inputJson')}
            value={input}
            onChange={setInput}
            placeholder={isYamlToJson ? t('toolbox.tools.yamlJsonConverter.placeholderYaml') : t('toolbox.tools.yamlJsonConverter.placeholderJson')}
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
                <SelectItem value="yamlToJson">{t('toolbox.tools.yamlJsonConverter.directionYamlToJson')}</SelectItem>
                <SelectItem value="jsonToYaml">{t('toolbox.tools.yamlJsonConverter.directionJsonToYaml')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={preferences.indent} onValueChange={(value) => setPreferences({ indent: value })}>
              <SelectTrigger className="w-32 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2">{t('toolbox.tools.yamlJsonConverter.indentOption2')}</SelectItem>
                <SelectItem value="4">{t('toolbox.tools.yamlJsonConverter.indentOption4')}</SelectItem>
              </SelectContent>
            </Select>
          </ToolOptionGroup>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection
          title={isYamlToJson ? t('toolbox.tools.yamlJsonConverter.outputJson') : t('toolbox.tools.yamlJsonConverter.outputYaml')}
        >
          <ToolTextArea
            label={isYamlToJson ? t('toolbox.tools.yamlJsonConverter.outputJson') : t('toolbox.tools.yamlJsonConverter.outputYaml')}
            value={output}
            readOnly
            rows={10}
          />

          {output && (
            <ToolActionRow className="mt-3">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={handleDownload}>
                <Download className="h-3.5 w-3.5" />
                {t('toolbox.actions.download')}
              </Button>
            </ToolActionRow>
          )}
        </ToolSection>
      </div>
    </div>
  );
}
