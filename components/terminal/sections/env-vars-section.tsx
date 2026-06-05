'use client';

import { TerminalEnvVars } from '@/components/terminal/terminal-env-vars';
import type { UseTerminalReturn } from '@/hooks/terminal/use-terminal';

interface EnvVarsSectionProps {
  terminal: UseTerminalReturn;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export function EnvVarsSection({ terminal, t }: EnvVarsSectionProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('terminal.sectionEnvVars')}</h2>
        <p className="text-sm text-muted-foreground">{t('terminal.sectionEnvVarsDesc')}</p>
      </div>

      <TerminalEnvVars
        shellEnvVars={terminal.shellEnvVars}
        onFetchShellEnvVars={terminal.fetchShellEnvVars}
        onRevealShellEnvVar={terminal.revealShellEnvVar}
        loading={terminal.loading}
      />
    </div>
  );
}
