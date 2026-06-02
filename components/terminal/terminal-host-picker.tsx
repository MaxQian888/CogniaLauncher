'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, Star, TerminalSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { KeepOpenStrategy, TerminalHostInfo } from '@/types/tauri';

interface TerminalHostPickerProps {
  hosts: TerminalHostInfo[];
  defaultHostId: string | null;
  loading?: boolean;
  onSetDefault: (hostId: string) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const KEEP_OPEN_LABEL_KEY: Record<KeepOpenStrategy, string> = {
  shellSwitch: 'terminal.hostKeepOpenShellSwitch',
  hostFlagHold: 'terminal.hostKeepOpenHostFlagHold',
  execShell: 'terminal.hostKeepOpenExecShell',
  unsupported: 'terminal.hostKeepOpenUnsupported',
};

export function TerminalHostPicker({
  hosts,
  defaultHostId,
  loading = false,
  onSetDefault,
  t,
}: TerminalHostPickerProps) {
  if (!loading && hosts.length === 0) {
    return (
      <div className="px-4 py-6 text-center text-sm text-muted-foreground">
        {t('terminal.hostNoneDetected')}
      </div>
    );
  }

  return (
    <ul className="divide-y" data-testid="terminal-host-list">
      {hosts.map((host) => {
        const isDefault = host.id === defaultHostId;
        return (
          <li
            key={host.id}
            className="flex items-center justify-between gap-3 px-4 py-2.5"
            data-testid={`terminal-host-${host.id}`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <TerminalSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">{host.name}</span>
                  {isDefault && (
                    <Badge variant="secondary" className="h-5 gap-1 px-1.5 text-[10px]">
                      <Star className="h-3 w-3" />
                      {t('terminal.hostDefault')}
                    </Badge>
                  )}
                  {!host.capabilities.runCommand && (
                    <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                      {t('terminal.hostKeepOpenUnsupported')}
                    </Badge>
                  )}
                </div>
                <p className="truncate text-xs text-muted-foreground" title={host.executablePath}>
                  {host.executablePath}
                  {host.version ? ` · ${host.version}` : ''}
                </p>
                <p className="text-[11px] text-muted-foreground/80">
                  {t(KEEP_OPEN_LABEL_KEY[host.capabilities.keepOpen])}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant={isDefault ? 'secondary' : 'outline'}
              className={cn('h-7 shrink-0 text-xs')}
              disabled={isDefault}
              onClick={() => onSetDefault(host.id)}
            >
              {isDefault ? (
                <Check className="mr-1 h-3 w-3" />
              ) : (
                <Star className="mr-1 h-3 w-3" />
              )}
              {isDefault ? t('terminal.hostDefault') : t('terminal.hostSetDefault')}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
