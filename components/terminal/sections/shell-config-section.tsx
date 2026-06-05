'use client';

import { Badge } from '@/components/ui/badge';
import { TerminalShellConfig } from '@/components/terminal/terminal-shell-config';
import type { UseTerminalReturn } from '@/hooks/terminal/use-terminal';

interface ConfigRefreshIntent {
  signal: number;
  configEntries: boolean;
  configMetadata: boolean;
}

interface ShellConfigSectionProps {
  terminal: UseTerminalReturn;
  configDirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onRequestDiscard: () => void;
  discardSignal: number;
  refreshIntent: ConfigRefreshIntent;
  onRefreshHandled: (handled: { configEntries: boolean; configMetadata: boolean }) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export function ShellConfigSection({
  terminal,
  configDirty,
  onDirtyChange,
  onRequestDiscard,
  discardSignal,
  refreshIntent,
  onRefreshHandled,
  t,
}: ShellConfigSectionProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <h2 className="text-lg font-semibold">{t('terminal.sectionShellConfig')}</h2>
          <p className="text-sm text-muted-foreground">{t('terminal.sectionShellConfigDesc')}</p>
        </div>
        {configDirty && (
          <Badge variant="outline" className="border-amber-500/50 text-amber-500">
            {t('terminal.unsaved')}
          </Badge>
        )}
      </div>

      <TerminalShellConfig
        shells={terminal.shells}
        onReadConfig={terminal.readShellConfig}
        onFetchConfigEntries={terminal.fetchConfigEntries}
        onParseConfigContent={terminal.parseConfigContent}
        onValidateConfigContent={terminal.validateConfigContent}
        onBackupConfig={terminal.backupShellConfig}
        onWriteConfig={terminal.writeShellConfig}
        onGetConfigEditorMetadata={terminal.getConfigEditorMetadata}
        onRestoreConfigSnapshot={terminal.restoreConfigSnapshot}
        mutationStatus={terminal.configMutationState.status}
        mutationMessage={terminal.configMutationState.message}
        mutationResult={terminal.configMutationState.result}
        onClearMutationState={terminal.clearConfigMutationState}
        onDirtyChange={onDirtyChange}
        onRequestDiscard={onRequestDiscard}
        discardSignal={discardSignal}
        refreshIntent={refreshIntent}
        onRefreshHandled={onRefreshHandled}
      />
    </div>
  );
}
