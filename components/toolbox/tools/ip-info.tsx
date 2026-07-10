'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ToolSection,
  ToolActionRow,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { getNetworkInterfaces, isTauri, toolboxGetPublicIp } from '@/lib/tauri';
import type { NetworkInterfaceInfo } from '@/types/tauri';
import type { ToolComponentProps } from '@/types/toolbox';
import { Globe, RefreshCw, Loader2 } from 'lucide-react';

export default function IpInfo({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [interfaces, setInterfaces] = useState<NetworkInterfaceInfo[]>([]);
  const [publicIp, setPublicIp] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [publicLoading, setPublicLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!isTauri()) return;
    setLoading(true);
    setError(null);
    try {
      const list = await getNetworkInterfaces();
      setInterfaces(list.filter((iface) => iface.ipAddresses.length > 0));
    } catch (e) {
      setError(typeof e === 'string' ? e : t('toolbox.tools.ipInfo.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useToolIO({
    getOutput: () =>
      interfaces
        .map((iface) => `${iface.name}\t${iface.ipAddresses.join(', ')}\t${iface.macAddress}`)
        .join('\n'),
  });

  const fetchPublicIp = useCallback(async () => {
    setPublicLoading(true);
    setPublicError(null);
    try {
      setPublicIp(await toolboxGetPublicIp());
    } catch (e) {
      setPublicError(typeof e === 'string' ? e : t('toolbox.tools.ipInfo.publicError'));
    } finally {
      setPublicLoading(false);
    }
  }, [t]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={t('toolbox.tools.ipInfo.interfacesTitle')}
          headerRight={
            <Button size="sm" variant="outline" className="gap-1.5" onClick={refresh} disabled={loading}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {t('toolbox.tools.ipInfo.refresh')}
            </Button>
          }
        >
          {error && <ToolValidationMessage message={error} />}
          {!error && interfaces.length === 0 && !loading && (
            <p className="text-xs text-muted-foreground">{t('toolbox.tools.ipInfo.noInterfaces')}</p>
          )}
          <div className="space-y-3">
            {interfaces.map((iface) => (
              <div key={iface.name} className="rounded-md border p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{iface.name}</span>
                  <Badge variant="outline" className="font-mono text-xs">
                    MTU {iface.mtu}
                  </Badge>
                </div>
                <div className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[max-content_1fr]">
                  <span className="text-muted-foreground">{t('toolbox.tools.ipInfo.ipAddresses')}</span>
                  <span className="font-mono break-all">{iface.ipAddresses.join(', ')}</span>
                  <span className="text-muted-foreground">{t('toolbox.tools.ipInfo.macAddress')}</span>
                  <span className="font-mono">{iface.macAddress || '—'}</span>
                  <span className="text-muted-foreground">{t('toolbox.tools.ipInfo.traffic')}</span>
                  <span className="font-mono">
                    ↓ {iface.totalReceivedHuman} · ↑ {iface.totalTransmittedHuman}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </ToolSection>

        <ToolSection
          title={t('toolbox.tools.ipInfo.publicTitle')}
          description={t('toolbox.tools.ipInfo.publicNote')}
        >
          <ToolActionRow>
            <Button size="sm" className="gap-1.5" onClick={fetchPublicIp} disabled={publicLoading}>
              {publicLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
              {t('toolbox.tools.ipInfo.fetchPublic')}
            </Button>
            {publicIp && (
              <Badge variant="secondary" className="font-mono text-sm">
                {publicIp}
              </Badge>
            )}
          </ToolActionRow>
          {publicError && <ToolValidationMessage className="mt-2" message={publicError} />}
        </ToolSection>
      </div>
    </div>
  );
}
