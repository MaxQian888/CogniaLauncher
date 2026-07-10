"use client";

import { useEffect, useState } from "react";
import { isTauri, pluginListContributions } from "@/lib/tauri";
import type { PluginCommandContribution } from "@/types/plugin";

/**
 * Loads discoverable command-palette contributions declared by installed plugins
 * (`[[contributes.commands]]`). Desktop-only; resolves to an empty list on web.
 */
export function usePluginContributions() {
  const [commands, setCommands] = useState<PluginCommandContribution[]>([]);

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    pluginListContributions()
      .then((list) => {
        if (!cancelled) setCommands(list.filter((c) => c.discoverable));
      })
      .catch(() => {
        if (!cancelled) setCommands([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { commands };
}
