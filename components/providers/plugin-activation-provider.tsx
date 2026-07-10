"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isTauri, pluginActivateForEvent } from "@/lib/tauri";

interface PluginActivationProviderProps {
  children: ReactNode;
}

/**
 * Fires plugin activation events so plugins that declare `activation_events` are
 * eagerly activated:
 *  - `onStartupFinished` once on mount (also activates `*` plugins, since any
 *    trigger matches a `*` activation event on the host side);
 *  - `onView:<path>` on each route change (deduped).
 *
 * Best-effort and desktop only. `onCommand:<toolId>` is fired from the toolbox
 * tool runner; `onEvent:<name>` is fired by the backend during event dispatch.
 */
export function PluginActivationProvider({ children }: PluginActivationProviderProps) {
  const pathname = usePathname();
  const lastPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    void pluginActivateForEvent("onStartupFinished");
  }, []);

  useEffect(() => {
    if (!isTauri() || !pathname || pathname === lastPathRef.current) return;
    lastPathRef.current = pathname;
    void pluginActivateForEvent(`onView:${pathname}`);
  }, [pathname]);

  return <>{children}</>;
}
