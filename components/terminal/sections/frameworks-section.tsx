'use client';

import { TerminalShellFramework } from '@/components/terminal/terminal-shell-framework';
import type { UseTerminalReturn } from '@/hooks/terminal/use-terminal';

interface FrameworksSectionProps {
  terminal: UseTerminalReturn;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export function FrameworksSection({ terminal, t }: FrameworksSectionProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('terminal.sectionFrameworks')}</h2>
        <p className="text-sm text-muted-foreground">{t('terminal.sectionFrameworksDesc')}</p>
      </div>

      <TerminalShellFramework
        shells={terminal.shells}
        frameworks={terminal.frameworks}
        plugins={terminal.plugins}
        frameworkReadouts={terminal.frameworkReadouts}
        frameworkCacheStats={terminal.frameworkCacheStats}
        frameworkCacheLoading={terminal.frameworkCacheLoading}
        onDetectFrameworks={terminal.detectFrameworks}
        onFetchPlugins={terminal.fetchPlugins}
        onFetchCacheStats={terminal.fetchFrameworkCacheStats}
        onGetFrameworkCacheInfo={terminal.getSingleFrameworkCacheInfo}
        onCleanFrameworkCache={terminal.cleanFrameworkCache}
        loading={terminal.loading}
      />
    </div>
  );
}
