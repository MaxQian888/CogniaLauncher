'use client';

import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { ToolSection, ToolTextArea } from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useCopyToClipboard } from '@/hooks/shared/use-clipboard';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import type { ToolComponentProps } from '@/types/toolbox';

/**
 * Standard HTTP status reason phrases (RFC 9110 + common extensions). The reason
 * phrases are protocol terms and are intentionally shown in English (like "JWT"
 * or "ISO 8601"); only the class labels + UI chrome are localized.
 */
const HTTP_STATUS: Array<{ code: number; phrase: string }> = [
  { code: 100, phrase: 'Continue' },
  { code: 101, phrase: 'Switching Protocols' },
  { code: 102, phrase: 'Processing' },
  { code: 103, phrase: 'Early Hints' },
  { code: 200, phrase: 'OK' },
  { code: 201, phrase: 'Created' },
  { code: 202, phrase: 'Accepted' },
  { code: 203, phrase: 'Non-Authoritative Information' },
  { code: 204, phrase: 'No Content' },
  { code: 205, phrase: 'Reset Content' },
  { code: 206, phrase: 'Partial Content' },
  { code: 207, phrase: 'Multi-Status' },
  { code: 208, phrase: 'Already Reported' },
  { code: 226, phrase: 'IM Used' },
  { code: 300, phrase: 'Multiple Choices' },
  { code: 301, phrase: 'Moved Permanently' },
  { code: 302, phrase: 'Found' },
  { code: 303, phrase: 'See Other' },
  { code: 304, phrase: 'Not Modified' },
  { code: 307, phrase: 'Temporary Redirect' },
  { code: 308, phrase: 'Permanent Redirect' },
  { code: 400, phrase: 'Bad Request' },
  { code: 401, phrase: 'Unauthorized' },
  { code: 402, phrase: 'Payment Required' },
  { code: 403, phrase: 'Forbidden' },
  { code: 404, phrase: 'Not Found' },
  { code: 405, phrase: 'Method Not Allowed' },
  { code: 406, phrase: 'Not Acceptable' },
  { code: 407, phrase: 'Proxy Authentication Required' },
  { code: 408, phrase: 'Request Timeout' },
  { code: 409, phrase: 'Conflict' },
  { code: 410, phrase: 'Gone' },
  { code: 411, phrase: 'Length Required' },
  { code: 412, phrase: 'Precondition Failed' },
  { code: 413, phrase: 'Content Too Large' },
  { code: 414, phrase: 'URI Too Long' },
  { code: 415, phrase: 'Unsupported Media Type' },
  { code: 416, phrase: 'Range Not Satisfiable' },
  { code: 417, phrase: 'Expectation Failed' },
  { code: 418, phrase: "I'm a teapot" },
  { code: 421, phrase: 'Misdirected Request' },
  { code: 422, phrase: 'Unprocessable Content' },
  { code: 423, phrase: 'Locked' },
  { code: 424, phrase: 'Failed Dependency' },
  { code: 425, phrase: 'Too Early' },
  { code: 426, phrase: 'Upgrade Required' },
  { code: 428, phrase: 'Precondition Required' },
  { code: 429, phrase: 'Too Many Requests' },
  { code: 431, phrase: 'Request Header Fields Too Large' },
  { code: 451, phrase: 'Unavailable For Legal Reasons' },
  { code: 500, phrase: 'Internal Server Error' },
  { code: 501, phrase: 'Not Implemented' },
  { code: 502, phrase: 'Bad Gateway' },
  { code: 503, phrase: 'Service Unavailable' },
  { code: 504, phrase: 'Gateway Timeout' },
  { code: 505, phrase: 'HTTP Version Not Supported' },
  { code: 506, phrase: 'Variant Also Negotiates' },
  { code: 507, phrase: 'Insufficient Storage' },
  { code: 508, phrase: 'Loop Detected' },
  { code: 510, phrase: 'Not Extended' },
  { code: 511, phrase: 'Network Authentication Required' },
];

const CLASS_VARIANT: Record<number, 'secondary' | 'default' | 'outline' | 'destructive'> = {
  1: 'secondary',
  2: 'default',
  3: 'outline',
  4: 'destructive',
  5: 'destructive',
};

export default function HttpStatusLookup({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { copy } = useCopyToClipboard();
  const [query, setQuery] = useState('');

  useToolIO({ onInject: setQuery });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HTTP_STATUS;
    return HTTP_STATUS.filter(
      (item) => String(item.code).includes(q) || item.phrase.toLowerCase().includes(q),
    );
  }, [query]);

  const groups = useMemo(() => {
    const map = new Map<number, typeof HTTP_STATUS>();
    for (const item of filtered) {
      const cls = Math.floor(item.code / 100);
      const list = map.get(cls) ?? [];
      list.push(item);
      map.set(cls, list);
    }
    return [...map.entries()].sort(([a], [b]) => a - b);
  }, [filtered]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.httpStatusLookup.search')}>
          <ToolTextArea
            label={t('toolbox.tools.httpStatusLookup.search')}
            value={query}
            onChange={setQuery}
            placeholder={t('toolbox.tools.httpStatusLookup.searchPlaceholder')}
            rows={1}
            showCopy={false}
            showClear
          />
        </ToolSection>

        {groups.length === 0 ? (
          <ToolSection title={t('toolbox.tools.httpStatusLookup.results')}>
            <p className="py-4 text-center text-sm text-muted-foreground">
              {t('toolbox.tools.httpStatusLookup.noResults')}
            </p>
          </ToolSection>
        ) : (
          groups.map(([cls, items]) => (
            <ToolSection
              key={cls}
              title={t(`toolbox.tools.httpStatusLookup.class_${cls}`)}
              headerRight={<Badge variant="outline">{items.length}</Badge>}
            >
              <div className="space-y-1.5">
                {items.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => copy(`${item.code} ${item.phrase}`)}
                    className="flex w-full items-center gap-3 rounded-md border px-3 py-1.5 text-left text-sm transition-colors hover:bg-accent/30"
                    data-testid={`http-status-${item.code}`}
                  >
                    <Badge variant={CLASS_VARIANT[cls]} className="font-mono">
                      {item.code}
                    </Badge>
                    <span>{item.phrase}</span>
                  </button>
                ))}
              </div>
            </ToolSection>
          ))
        )}
      </div>
    </div>
  );
}
