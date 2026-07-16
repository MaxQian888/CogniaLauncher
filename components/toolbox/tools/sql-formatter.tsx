'use client';

import { useCallback, useMemo, useState } from 'react';
import { format, type SqlLanguage, type KeywordCase } from 'sql-formatter';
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
  dialect: 'sql',
  keywordCase: 'upper',
} as const;

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function SqlFormatter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('sql-formatter', DEFAULT_PREFERENCES);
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
      const formatted = format(input, {
        language: preferences.dialect as SqlLanguage,
        keywordCase: preferences.keywordCase as KeywordCase,
      });
      return { output: formatted, error: null };
    } catch (e) {
      return {
        output: '',
        error: (e as Error).message || t('toolbox.tools.sqlFormatter.invalidInput'),
      };
    }
  }, [input, preferences.dialect, preferences.keywordCase, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  const handleDownload = useCallback(async () => {
    if (!output) return;
    await downloadTextFile(output, 'formatted.sql', {
      mimeType: 'text/plain',
      filterName: 'SQL',
      filterExtensions: ['sql'],
    });
  }, [output]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.sqlFormatter.input')}>
          <ToolTextArea
            label={t('toolbox.tools.sqlFormatter.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.sqlFormatter.placeholder')}
            showPaste
            showClear
            rows={10}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />

          <ToolOptionGroup className="mt-3">
            <Select value={preferences.dialect} onValueChange={(value) => setPreferences({ dialect: value })}>
              <SelectTrigger className="w-40 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sql">{t('toolbox.tools.sqlFormatter.dialectSql')}</SelectItem>
                <SelectItem value="postgresql">{t('toolbox.tools.sqlFormatter.dialectPostgresql')}</SelectItem>
                <SelectItem value="mysql">{t('toolbox.tools.sqlFormatter.dialectMysql')}</SelectItem>
                <SelectItem value="sqlite">{t('toolbox.tools.sqlFormatter.dialectSqlite')}</SelectItem>
                <SelectItem value="mariadb">{t('toolbox.tools.sqlFormatter.dialectMariadb')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={preferences.keywordCase} onValueChange={(value) => setPreferences({ keywordCase: value })}>
              <SelectTrigger className="w-40 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="upper">{t('toolbox.tools.sqlFormatter.keywordCaseUpper')}</SelectItem>
                <SelectItem value="lower">{t('toolbox.tools.sqlFormatter.keywordCaseLower')}</SelectItem>
                <SelectItem value="preserve">{t('toolbox.tools.sqlFormatter.keywordCasePreserve')}</SelectItem>
              </SelectContent>
            </Select>
          </ToolOptionGroup>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection title={t('toolbox.tools.sqlFormatter.output')}>
          <ToolTextArea
            label={t('toolbox.tools.sqlFormatter.output')}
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
