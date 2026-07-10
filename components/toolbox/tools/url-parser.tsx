'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

interface ParsedUrl {
  protocol: string;
  username: string;
  password: string;
  host: string;
  hostname: string;
  port: string;
  pathname: string;
  search: string;
  hash: string;
  origin: string;
  params: Array<{ key: string; value: string }>;
}

function parseUrl(raw: string): ParsedUrl {
  const url = new URL(raw);
  return {
    protocol: url.protocol,
    username: url.username,
    password: url.password,
    host: url.host,
    hostname: url.hostname,
    port: url.port,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    origin: url.origin,
    params: Array.from(url.searchParams.entries()).map(([key, value]) => ({ key, value })),
  };
}

export default function UrlParser({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const { result, error } = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) return { result: null as ParsedUrl | null, error: null as string | null };
    if (trimmed.length > TOOLBOX_LIMITS.converterChars) {
      return {
        result: null,
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }
    try {
      return { result: parseUrl(trimmed), error: null };
    } catch {
      return { result: null, error: t('toolbox.tools.urlParser.invalidUrl') };
    }
  }, [input, t]);

  const getOutput = useCallback(() => {
    if (!result) return '';
    const { params, ...fields } = result;
    return JSON.stringify(
      { ...fields, queryParams: Object.fromEntries(params.map((p) => [p.key, p.value])) },
      null,
      2,
    );
  }, [result]);

  useToolIO({ onInject: setInput, getOutput });

  const fields = useMemo(
    () =>
      result
        ? [
            { key: 'protocol', label: t('toolbox.tools.urlParser.protocol'), value: result.protocol },
            { key: 'username', label: t('toolbox.tools.urlParser.username'), value: result.username },
            { key: 'password', label: t('toolbox.tools.urlParser.password'), value: result.password },
            { key: 'host', label: t('toolbox.tools.urlParser.host'), value: result.host },
            { key: 'hostname', label: t('toolbox.tools.urlParser.hostname'), value: result.hostname },
            { key: 'port', label: t('toolbox.tools.urlParser.port'), value: result.port },
            { key: 'pathname', label: t('toolbox.tools.urlParser.pathname'), value: result.pathname },
            { key: 'search', label: t('toolbox.tools.urlParser.search'), value: result.search },
            { key: 'hash', label: t('toolbox.tools.urlParser.hash'), value: result.hash },
            { key: 'origin', label: t('toolbox.tools.urlParser.origin'), value: result.origin },
          ]
        : [],
    [result, t],
  );

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.urlParser.input')}>
          <ToolTextArea
            label={t('toolbox.tools.urlParser.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.urlParser.placeholder')}
            showPaste
            showClear
            rows={2}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {result && (
          <>
            <ToolSection title={t('toolbox.tools.urlParser.components')}>
              <div className="space-y-1.5">
                {fields.map((field) => (
                  <div
                    key={field.key}
                    className="flex items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-sm"
                    data-testid={`url-parser-${field.key}`}
                  >
                    <span className="text-muted-foreground">{field.label}</span>
                    <span className="select-all break-all font-mono">{field.value || '—'}</span>
                  </div>
                ))}
              </div>
            </ToolSection>

            <ToolSection title={t('toolbox.tools.urlParser.queryParams')}>
              {result.params.length === 0 ? (
                <p className="py-2 text-center text-sm text-muted-foreground">
                  {t('toolbox.tools.urlParser.noParams')}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('toolbox.tools.urlParser.paramKey')}</TableHead>
                      <TableHead>{t('toolbox.tools.urlParser.paramValue')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.params.map((param, i) => (
                      <TableRow key={`${param.key}-${i}`}>
                        <TableCell className="font-mono">{param.key}</TableCell>
                        <TableCell className="break-all font-mono">{param.value}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </ToolSection>
          </>
        )}
      </div>
    </div>
  );
}
