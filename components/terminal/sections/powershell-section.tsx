'use client';

import { TerminalPsManagement } from '@/components/terminal/terminal-ps-management';
import { TerminalPsModulesTable } from '@/components/terminal/terminal-ps-modules-table';
import type { UseTerminalReturn } from '@/hooks/terminal/use-terminal';

interface PowerShellSectionProps {
  terminal: UseTerminalReturn;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export function PowerShellSection({ terminal, t }: PowerShellSectionProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('terminal.sectionPowerShell')}</h2>
        <p className="text-sm text-muted-foreground">{t('terminal.sectionPowerShellDesc')}</p>
      </div>

      <TerminalPsManagement
        psProfiles={terminal.psProfiles}
        executionPolicy={terminal.executionPolicy}
        onFetchPSProfiles={terminal.fetchPSProfiles}
        onReadPSProfile={terminal.readPSProfile}
        onWritePSProfile={terminal.writePSProfile}
        onFetchExecutionPolicy={terminal.fetchExecutionPolicy}
        onSetExecutionPolicy={terminal.setExecutionPolicy}
        loading={terminal.loading}
      />

      <TerminalPsModulesTable
        modules={terminal.psModules}
        scripts={terminal.psScripts}
        onFetchModules={terminal.fetchPSModules}
        onFetchScripts={terminal.fetchPSScripts}
        onInstallModule={terminal.installPSModule}
        onUninstallModule={terminal.uninstallPSModule}
        onUpdateModule={terminal.updatePSModule}
        onSearchModules={terminal.searchPSModules}
        loading={terminal.loading}
      />
    </div>
  );
}
