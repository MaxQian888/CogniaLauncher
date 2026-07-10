'use client';

import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { ToolSection, ToolTextArea } from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import type { ToolComponentProps } from '@/types/toolbox';

/**
 * Common file extension <-> MIME type pairs, bundled offline. Extensions and
 * MIME strings are format identifiers and are intentionally left in English
 * (like HTTP reason phrases); only the surrounding UI chrome is localized.
 */
const MIME_TYPES: Array<{ ext: string; mime: string }> = [
  { ext: 'txt', mime: 'text/plain' },
  { ext: 'html', mime: 'text/html' },
  { ext: 'htm', mime: 'text/html' },
  { ext: 'css', mime: 'text/css' },
  { ext: 'csv', mime: 'text/csv' },
  { ext: 'md', mime: 'text/markdown' },
  { ext: 'xml', mime: 'application/xml' },
  { ext: 'js', mime: 'text/javascript' },
  { ext: 'mjs', mime: 'text/javascript' },
  { ext: 'cjs', mime: 'text/javascript' },
  { ext: 'json', mime: 'application/json' },
  { ext: 'jsonld', mime: 'application/ld+json' },
  { ext: 'yaml', mime: 'application/x-yaml' },
  { ext: 'yml', mime: 'application/x-yaml' },
  { ext: 'ics', mime: 'text/calendar' },
  { ext: 'rtf', mime: 'application/rtf' },
  { ext: 'vtt', mime: 'text/vtt' },
  { ext: 'png', mime: 'image/png' },
  { ext: 'jpg', mime: 'image/jpeg' },
  { ext: 'jpeg', mime: 'image/jpeg' },
  { ext: 'jfif', mime: 'image/jpeg' },
  { ext: 'gif', mime: 'image/gif' },
  { ext: 'webp', mime: 'image/webp' },
  { ext: 'svg', mime: 'image/svg+xml' },
  { ext: 'bmp', mime: 'image/bmp' },
  { ext: 'ico', mime: 'image/vnd.microsoft.icon' },
  { ext: 'tif', mime: 'image/tiff' },
  { ext: 'tiff', mime: 'image/tiff' },
  { ext: 'avif', mime: 'image/avif' },
  { ext: 'heic', mime: 'image/heic' },
  { ext: 'heif', mime: 'image/heif' },
  { ext: 'mp3', mime: 'audio/mpeg' },
  { ext: 'wav', mime: 'audio/wav' },
  { ext: 'ogg', mime: 'audio/ogg' },
  { ext: 'oga', mime: 'audio/ogg' },
  { ext: 'weba', mime: 'audio/webm' },
  { ext: 'aac', mime: 'audio/aac' },
  { ext: 'flac', mime: 'audio/flac' },
  { ext: 'mid', mime: 'audio/midi' },
  { ext: 'midi', mime: 'audio/midi' },
  { ext: 'opus', mime: 'audio/opus' },
  { ext: 'm4a', mime: 'audio/mp4' },
  { ext: 'mp4', mime: 'video/mp4' },
  { ext: 'm4v', mime: 'video/mp4' },
  { ext: 'webm', mime: 'video/webm' },
  { ext: 'ogv', mime: 'video/ogg' },
  { ext: 'avi', mime: 'video/x-msvideo' },
  { ext: 'mov', mime: 'video/quicktime' },
  { ext: 'mkv', mime: 'video/x-matroska' },
  { ext: '3gp', mime: 'video/3gpp' },
  { ext: '3g2', mime: 'video/3gpp2' },
  { ext: 'ts', mime: 'video/mp2t' },
  { ext: 'pdf', mime: 'application/pdf' },
  { ext: 'doc', mime: 'application/msword' },
  { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  { ext: 'xls', mime: 'application/vnd.ms-excel' },
  { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  { ext: 'ppt', mime: 'application/vnd.ms-powerpoint' },
  { ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  { ext: 'odt', mime: 'application/vnd.oasis.opendocument.text' },
  { ext: 'ods', mime: 'application/vnd.oasis.opendocument.spreadsheet' },
  { ext: 'odp', mime: 'application/vnd.oasis.opendocument.presentation' },
  { ext: 'epub', mime: 'application/epub+zip' },
  { ext: 'azw', mime: 'application/vnd.amazon.ebook' },
  { ext: 'zip', mime: 'application/zip' },
  { ext: 'rar', mime: 'application/vnd.rar' },
  { ext: '7z', mime: 'application/x-7z-compressed' },
  { ext: 'tar', mime: 'application/x-tar' },
  { ext: 'gz', mime: 'application/gzip' },
  { ext: 'bz2', mime: 'application/x-bzip2' },
  { ext: 'xz', mime: 'application/x-xz' },
  { ext: 'ttf', mime: 'font/ttf' },
  { ext: 'otf', mime: 'font/otf' },
  { ext: 'woff', mime: 'font/woff' },
  { ext: 'woff2', mime: 'font/woff2' },
  { ext: 'eot', mime: 'application/vnd.ms-fontobject' },
  { ext: 'exe', mime: 'application/x-msdownload' },
  { ext: 'msi', mime: 'application/x-msi' },
  { ext: 'apk', mime: 'application/vnd.android.package-archive' },
  { ext: 'deb', mime: 'application/vnd.debian.binary-package' },
  { ext: 'rpm', mime: 'application/x-rpm' },
  { ext: 'dmg', mime: 'application/x-apple-diskimage' },
  { ext: 'iso', mime: 'application/x-iso9660-image' },
  { ext: 'bin', mime: 'application/octet-stream' },
  { ext: 'wasm', mime: 'application/wasm' },
  { ext: 'php', mime: 'application/x-httpd-php' },
  { ext: 'sh', mime: 'application/x-sh' },
  { ext: 'jar', mime: 'application/java-archive' },
];

export default function MimeTypeLookup({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [query, setQuery] = useState('');
  useToolIO({ onInject: setQuery });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\./, '');
    if (!q) return [];
    return MIME_TYPES.filter((item) => item.ext.includes(q) || item.mime.includes(q));
  }, [query]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.mimeTypeLookup.search')}>
          <ToolTextArea
            label={t('toolbox.tools.mimeTypeLookup.search')}
            value={query}
            onChange={setQuery}
            placeholder={t('toolbox.tools.mimeTypeLookup.searchPlaceholder')}
            rows={1}
            showCopy={false}
            showClear
          />
        </ToolSection>

        {query.trim() && (
          <ToolSection
            title={t('toolbox.tools.mimeTypeLookup.results')}
            headerRight={<Badge variant="outline">{filtered.length}</Badge>}
          >
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                {t('toolbox.tools.mimeTypeLookup.noResults')}
              </p>
            ) : (
              <div className="space-y-1.5">
                {filtered.map((item, i) => (
                  <div
                    key={`${item.ext}-${item.mime}-${i}`}
                    className="flex items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-sm"
                    data-testid={`mime-row-${item.ext}`}
                  >
                    <Badge variant="secondary" className="font-mono">.{item.ext}</Badge>
                    <span className="text-right font-mono text-muted-foreground break-all">
                      {item.mime}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </ToolSection>
        )}
      </div>
    </div>
  );
}
