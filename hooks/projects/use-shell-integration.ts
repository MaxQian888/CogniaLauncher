'use client';

import { useCallback } from 'react';
import { toast } from 'sonner';
import * as tauri from '@/lib/tauri';
import { isTauri } from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { useProjectStore } from '@/lib/stores/project';
import type {
  HookInstallStatus,
  HookSnippet,
  ShellIntegrationReport,
} from '@/types/projects';

/**
 * Shell-integration management: detect per-shell install state, install /
 * uninstall the directory hook, and generate a copy-paste snippet as a
 * fallback. Unsupported shells (e.g. cmd) surface via `status.supported`.
 */
export function useShellIntegration() {
  const shellStatus = useProjectStore((s) => s.shellStatus);
  const dismissed = useProjectStore((s) => s.shellIntegrationDismissed);
  const setShellStatus = useProjectStore((s) => s.setShellStatus);
  const setDismissed = useProjectStore((s) => s.setShellIntegrationDismissed);

  const detect = useCallback(async (): Promise<HookInstallStatus[]> => {
    if (!isTauri()) return [];
    try {
      const status = await tauri.shellHookStatus();
      setShellStatus(status);
      return status;
    } catch (err) {
      toast.error(formatError(err));
      return [];
    }
  }, [setShellStatus]);

  const install = useCallback(
    async (shell: string): Promise<HookInstallStatus | null> => {
      if (!isTauri()) return null;
      try {
        const result = await tauri.shellHookInstall(shell);
        await detect();
        return result;
      } catch (err) {
        toast.error(formatError(err));
        return null;
      }
    },
    [detect],
  );

  const uninstall = useCallback(
    async (shell: string): Promise<HookInstallStatus | null> => {
      if (!isTauri()) return null;
      try {
        const result = await tauri.shellHookUninstall(shell);
        await detect();
        return result;
      } catch (err) {
        toast.error(formatError(err));
        return null;
      }
    },
    [detect],
  );

  const generate = useCallback(
    async (shell: string | null): Promise<HookSnippet | null> => {
      if (!isTauri()) return null;
      try {
        return await tauri.shellHookGenerate(shell);
      } catch (err) {
        toast.error(formatError(err));
        return null;
      }
    },
    [],
  );

  const dismiss = useCallback(() => {
    setDismissed(true);
  }, [setDismissed]);

  /** Run activation diagnostics (hook/shim/PATH/trust). */
  const runDoctor =
    useCallback(async (): Promise<ShellIntegrationReport | null> => {
      if (!isTauri()) return null;
      try {
        return await tauri.shellIntegrationDoctor();
      } catch (err) {
        toast.error(formatError(err));
        return null;
      }
    }, []);

  return {
    shellStatus,
    dismissed,
    detect,
    install,
    uninstall,
    generate,
    dismiss,
    runDoctor,
  };
}
