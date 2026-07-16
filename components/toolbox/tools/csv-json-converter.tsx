'use client';

import { useCallback, useMemo, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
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
/*  RFC-4180-ish CSV parsing                                                   */
/* -------------------------------------------------------------------------- */

function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const len = text.length;

  while (i < len) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (char === delimiter) {
      row.push(field);
      field = '';
      i += 1;
      continue;
    }
    if (char === '\r') {
      i += 1;
      continue;
    }
    if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
      continue;
    }
    field += char;
    i += 1;
  }

  if (inQuotes) throw new Error('Unterminated quoted field');
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function csvToJson(text: string, delimiter: string, hasHeader: boolean): unknown[] {
  const rows = parseCsv(text, delimiter).filter((r) => !(r.length === 1 && r[0] === ''));
  if (rows.length === 0) return [];

  if (!hasHeader) return rows;

  const [header, ...rest] = rows;
  return rest.map((r) => {
    const obj: Record<string, string> = {};
    header.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });
}

function escapeCsvField(value: unknown, delimiter: string): string {
  const str = value == null ? '' : String(value);
  if (str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function jsonToCsv(json: string, delimiter: string, hasHeader: boolean, arrayRequiredMessage: string): string {
  const parsed: unknown = JSON.parse(json);
  if (!Array.isArray(parsed)) throw new Error(arrayRequiredMessage);
  if (parsed.length === 0) return '';

  const isObjectArray = parsed.every((row) => typeof row === 'object' && row !== null && !Array.isArray(row));
  const lines: string[] = [];

  if (isObjectArray) {
    const headers: string[] = [];
    const headerSeen = new Set<string>();
    (parsed as Record<string, unknown>[]).forEach((row) => {
      Object.keys(row).forEach((key) => {
        if (!headerSeen.has(key)) {
          headerSeen.add(key);
          headers.push(key);
        }
      });
    });
    if (hasHeader) lines.push(headers.map((h) => escapeCsvField(h, delimiter)).join(delimiter));
    (parsed as Record<string, unknown>[]).forEach((row) => {
      lines.push(headers.map((h) => escapeCsvField(row[h], delimiter)).join(delimiter));
    });
  } else {
    (parsed as unknown[]).forEach((row) => {
      const arr = Array.isArray(row) ? row : [row];
      lines.push(arr.map((v) => escapeCsvField(v, delimiter)).join(delimiter));
    });
  }

  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const DEFAULT_PREFERENCES = {
  direction: 'csvToJson',
  delimiter: ',',
  hasHeader: true,
} as const;

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function CsvJsonConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('csv-json-converter', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  const isCsvToJson = preferences.direction === 'csvToJson';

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
      if (isCsvToJson) {
        const rows = csvToJson(input, preferences.delimiter, preferences.hasHeader);
        return { output: JSON.stringify(rows, null, 2), error: null };
      }
      const csv = jsonToCsv(
        input,
        preferences.delimiter,
        preferences.hasHeader,
        t('toolbox.tools.csvJsonConverter.arrayRequired'),
      );
      return { output: csv, error: null };
    } catch (e) {
      return {
        output: '',
        error: (e as Error).message || t('toolbox.tools.csvJsonConverter.invalidInput'),
      };
    }
  }, [input, isCsvToJson, preferences.delimiter, preferences.hasHeader, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  const handleDownload = useCallback(async () => {
    if (!output) return;
    if (isCsvToJson) {
      await downloadTextFile(output, 'converted.json', {
        mimeType: 'application/json',
        filterName: 'JSON',
        filterExtensions: ['json'],
      });
    } else {
      await downloadTextFile(output, 'converted.csv', {
        mimeType: 'text/csv',
        filterName: 'CSV',
        filterExtensions: ['csv'],
      });
    }
  }, [output, isCsvToJson]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={isCsvToJson ? t('toolbox.tools.csvJsonConverter.inputCsv') : t('toolbox.tools.csvJsonConverter.inputJson')}
        >
          <ToolTextArea
            label={isCsvToJson ? t('toolbox.tools.csvJsonConverter.inputCsv') : t('toolbox.tools.csvJsonConverter.inputJson')}
            value={input}
            onChange={setInput}
            placeholder={isCsvToJson ? t('toolbox.tools.csvJsonConverter.placeholderCsv') : t('toolbox.tools.csvJsonConverter.placeholderJson')}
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
                <SelectItem value="csvToJson">{t('toolbox.tools.csvJsonConverter.directionCsvToJson')}</SelectItem>
                <SelectItem value="jsonToCsv">{t('toolbox.tools.csvJsonConverter.directionJsonToCsv')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={preferences.delimiter} onValueChange={(value) => setPreferences({ delimiter: value })}>
              <SelectTrigger className="w-36 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value=",">{t('toolbox.tools.csvJsonConverter.delimiterComma')}</SelectItem>
                <SelectItem value=";">{t('toolbox.tools.csvJsonConverter.delimiterSemicolon')}</SelectItem>
                <SelectItem value={'\t'}>{t('toolbox.tools.csvJsonConverter.delimiterTab')}</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-2">
              <Switch
                id="csv-has-header"
                checked={preferences.hasHeader}
                onCheckedChange={(checked) => setPreferences({ hasHeader: checked })}
              />
              <Label htmlFor="csv-has-header" className="text-sm">{t('toolbox.tools.csvJsonConverter.hasHeader')}</Label>
            </div>
          </ToolOptionGroup>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection
          title={isCsvToJson ? t('toolbox.tools.csvJsonConverter.outputJson') : t('toolbox.tools.csvJsonConverter.outputCsv')}
        >
          <ToolTextArea
            label={isCsvToJson ? t('toolbox.tools.csvJsonConverter.outputJson') : t('toolbox.tools.csvJsonConverter.outputCsv')}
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
