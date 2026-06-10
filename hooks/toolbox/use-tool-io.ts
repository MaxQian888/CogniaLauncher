'use client';

import { useContext, useEffect } from 'react';
import { ToolShellContext } from '@/components/toolbox/tool-shell';
import type { UseToolIOOptions } from '@/types/toolbox-runtime';

/**
 * Opt a built-in tool into the surrounding ToolShell: register an input-injection
 * handler (for deep-link / "send to..." / history restore / "load example") and an
 * output getter (for "send to..." + history capture). No-op outside a ToolShell.
 *
 * Pass STABLE callbacks — `onInject` is typically a `useState` setter, `getOutput`
 * a `useCallback` returning the current output.
 */
export function useToolIO({ onInject, getOutput }: UseToolIOOptions): void {
  const shell = useContext(ToolShellContext);

  useEffect(() => {
    if (!shell) return;
    shell.registerInject(onInject ?? null);
    return () => shell.registerInject(null);
  }, [shell, onInject]);

  useEffect(() => {
    if (!shell) return;
    shell.registerGetOutput(getOutput ?? null);
    return () => shell.registerGetOutput(null);
  }, [shell, getOutput]);
}
