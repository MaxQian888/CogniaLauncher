'use client';

import { useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TerminalDetectedShells } from '@/components/terminal/terminal-detected-shells';
import { TerminalHostPicker } from '@/components/terminal/terminal-host-picker';
import type { UseTerminalReturn } from '@/hooks/terminal/use-terminal';

interface ShellEnvironmentSectionProps {
  terminal: UseTerminalReturn;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export function ShellEnvironmentSection({ terminal, t }: ShellEnvironmentSectionProps) {
  const { detectHosts, resourceStale } = terminal;
  useEffect(() => {
    if (resourceStale.hosts) {
      void detectHosts();
    }
  }, [detectHosts, resourceStale.hosts]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">{t('terminal.sectionShellEnvironment')}</h2>
          <p className="text-sm text-muted-foreground">{t('terminal.sectionShellEnvironmentDesc')}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => { terminal.detectShells(); }}
          disabled={terminal.loading}
          className="gap-1.5"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', terminal.loading && 'animate-spin')} />
          {t('common.refresh')}
        </Button>
      </div>

      <div className="rounded-lg border">
        <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            {t('terminal.tabShells')}
            {terminal.shells.length > 0 && (
              <Badge variant="secondary" className="h-5 min-w-5 px-1 text-xs">{terminal.shells.length}</Badge>
            )}
          </div>
        </div>
        <div className="p-0">
          <TerminalDetectedShells
            shells={terminal.shells}
            loading={terminal.shellsLoading}
            startupMeasurements={terminal.startupMeasurements}
            shellReadouts={terminal.shellReadouts}
            measuringShellId={terminal.measuringShellId}
            onMeasureStartup={terminal.measureStartup}
            healthResults={terminal.healthResults}
            checkingHealthShellId={terminal.checkingHealthShellId}
            onCheckShellHealth={terminal.checkShellHealth}
            onGetShellInfo={terminal.getShellInfo}
          />
        </div>
      </div>

      <div className="rounded-lg border">
        <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            {t('terminal.hostsTitle')}
            {terminal.hosts.length > 0 && (
              <Badge variant="secondary" className="h-5 min-w-5 px-1 text-xs">
                {terminal.hosts.length}
              </Badge>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { void terminal.detectHosts(); }}
            disabled={terminal.hostsLoading}
            className="gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', terminal.hostsLoading && 'animate-spin')} />
            {t('common.refresh')}
          </Button>
        </div>
        <p className="px-4 pt-2 text-xs text-muted-foreground">{t('terminal.hostsDescription')}</p>
        <TerminalHostPicker
          hosts={terminal.hosts}
          defaultHostId={terminal.defaultHostId}
          loading={terminal.hostsLoading}
          onSetDefault={terminal.setDefaultHost}
          t={t}
        />
      </div>
    </div>
  );
}
