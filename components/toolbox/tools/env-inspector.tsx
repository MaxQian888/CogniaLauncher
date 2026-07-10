'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  ToolSection,
  ToolActionRow,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { envvarListAll, isTauri } from '@/lib/tauri';
import type { ToolComponentProps } from '@/types/toolbox';
import { RefreshCw, Loader2, ExternalLink } from 'lucide-react';

export default function EnvInspector({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const router = useRouter();
  const [vars, setVars] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!isTauri()) return;
    setLoading(true);
    setError(null);
    try {
      setVars(await envvarListAll());
    } catch (e) {
      setError(typeof e === 'string' ? e : t('toolbox.tools.envInspector.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.entries(vars)
      .filter(([key, value]) => !q || key.toLowerCase().includes(q) || value.toLowerCase().includes(q))
      .sort(([a], [b]) => a.localeCompare(b));
  }, [vars, query]);

  useToolIO({
    getOutput: () => entries.map(([key, value]) => `${key}=${value}`).join('\n'),
  });

  const isPathVar = (key: string) => /^path$/i.test(key);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={t('toolbox.tools.envInspector.title')}
          headerRight={
            <Button size="sm" variant="outline" className="gap-1.5" onClick={refresh} disabled={loading}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {t('toolbox.tools.envInspector.refresh')}
            </Button>
          }
        >
          <ToolActionRow className="mb-3">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('toolbox.tools.envInspector.searchPlaceholder')}
              className="h-8 max-w-xs"
            />
            <Badge variant="secondary" className="font-mono text-xs">
              {t('toolbox.tools.envInspector.count', { count: entries.length })}
            </Badge>
          </ToolActionRow>

          {error && <ToolValidationMessage message={error} />}
          {!error && entries.length === 0 && !loading && (
            <p className="text-xs text-muted-foreground">{t('toolbox.tools.envInspector.noResults')}</p>
          )}

          <div className="max-h-[28rem] overflow-y-auto rounded-md border">
            <table className="w-full text-xs">
              <tbody>
                {entries.map(([key, value]) => (
                  <tr key={key} className="border-b last:border-b-0 align-top">
                    <td className="w-1/3 p-2 font-mono font-medium">
                      <div className="flex items-center gap-1.5">
                        {key}
                        {isPathVar(key) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5"
                            title={t('toolbox.tools.envInspector.managePath')}
                            onClick={() => router.push('/envvar')}
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span className="sr-only">{t('toolbox.tools.envInspector.managePath')}</span>
                          </Button>
                        )}
                      </div>
                    </td>
                    <td className="p-2 font-mono text-muted-foreground break-all">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ToolSection>
      </div>
    </div>
  );
}
