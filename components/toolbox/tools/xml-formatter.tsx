'use client';

import { useCallback, useMemo, useState } from 'react';
import { XMLParser, XMLBuilder, XMLValidator } from 'fast-xml-parser';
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
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function assertValidXml(xml: string): void {
  const result = XMLValidator.validate(xml);
  if (result !== true) {
    throw new Error(`${result.err.msg} (line ${result.err.line}, col ${result.err.col})`);
  }
}

function formatXml(xml: string, indentSize: number): string {
  const parser = new XMLParser({ ignoreAttributes: false, preserveOrder: true });
  const parsed = parser.parse(xml);
  const builder = new XMLBuilder({
    ignoreAttributes: false,
    preserveOrder: true,
    format: true,
    indentBy: ' '.repeat(indentSize),
  });
  return builder.build(parsed);
}

function minifyXml(xml: string): string {
  const parser = new XMLParser({ ignoreAttributes: false, preserveOrder: true, trimValues: true });
  const parsed = parser.parse(xml);
  const builder = new XMLBuilder({ ignoreAttributes: false, preserveOrder: true, format: false });
  return builder.build(parsed);
}

function xmlToJson(xml: string): string {
  const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: true, parseAttributeValue: true });
  const parsed = parser.parse(xml);
  return JSON.stringify(parsed, null, 2);
}

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const DEFAULT_PREFERENCES = {
  mode: 'format',
  indent: '2',
} as const;

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function XmlFormatter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('xml-formatter', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');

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
      assertValidXml(input);
      const indentSize = Number(preferences.indent);
      if (preferences.mode === 'minify') return { output: minifyXml(input), error: null };
      if (preferences.mode === 'toJson') return { output: xmlToJson(input), error: null };
      return { output: formatXml(input, indentSize), error: null };
    } catch (e) {
      return {
        output: '',
        error: (e as Error).message || t('toolbox.tools.xmlFormatter.invalidInput'),
      };
    }
  }, [input, preferences.indent, preferences.mode, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  const handleDownload = useCallback(async () => {
    if (!output) return;
    await downloadTextFile(output, 'formatted.xml', {
      mimeType: 'application/xml',
      filterName: 'XML',
      filterExtensions: ['xml'],
    });
  }, [output]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.xmlFormatter.input')}>
          <ToolTextArea
            label={t('toolbox.tools.xmlFormatter.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.xmlFormatter.placeholder')}
            showPaste
            showClear
            rows={10}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />

          <ToolOptionGroup className="mt-3">
            <Select value={preferences.mode} onValueChange={(value) => setPreferences({ mode: value })}>
              <SelectTrigger className="w-40 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="format">{t('toolbox.tools.xmlFormatter.modeFormat')}</SelectItem>
                <SelectItem value="minify">{t('toolbox.tools.xmlFormatter.modeMinify')}</SelectItem>
                <SelectItem value="toJson">{t('toolbox.tools.xmlFormatter.modeToJson')}</SelectItem>
              </SelectContent>
            </Select>

            {preferences.mode === 'format' && (
              <Select value={preferences.indent} onValueChange={(value) => setPreferences({ indent: value })}>
                <SelectTrigger className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">{t('toolbox.tools.xmlFormatter.indentOption2')}</SelectItem>
                  <SelectItem value="4">{t('toolbox.tools.xmlFormatter.indentOption4')}</SelectItem>
                </SelectContent>
              </Select>
            )}
          </ToolOptionGroup>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection title={t('toolbox.tools.xmlFormatter.output')}>
          <ToolTextArea
            label={t('toolbox.tools.xmlFormatter.output')}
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
