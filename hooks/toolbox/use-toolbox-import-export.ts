'use client';

import { useCallback, useState } from 'react';
import { isTauri, toolboxWriteToolOutput } from '@/lib/tauri';
import {
  applyToolboxPayload,
  buildToolboxPayload,
  validateToolboxPayload,
  type ToolboxConfigPayload,
  type ToolboxConfigSectionSelection,
} from '@/lib/toolbox/import-export-schema';
import type { ImportFileResult } from '@/types/toolbox-runtime';

// Domain type lives in types/toolbox-runtime.ts per the project's "all domain
// types live in types/" rule; re-exported here for backward-compatible imports.
export type { ImportFileResult } from '@/types/toolbox-runtime';

function defaultFileName(): string {
  const date = new Date().toISOString().slice(0, 10);
  return `cognia-toolbox-${date}.json`;
}

function downloadViaBlob(content: string, fileName: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function useToolboxImportExport() {
  const [busy, setBusy] = useState(false);

  /** Serialize selected sections to a JSON string (for preview / copy). */
  const serializeConfig = useCallback(
    (sections: ToolboxConfigSectionSelection): string => {
      const payload = buildToolboxPayload(sections, new Date().toISOString());
      return JSON.stringify(payload, null, 2);
    },
    [],
  );

  /**
   * Export selected sections to a file. Desktop: native save dialog +
   * toolbox_write_tool_output. Web: Blob download. Returns the written
   * path (desktop) or the file name (web), or null when cancelled.
   */
  const exportConfig = useCallback(
    async (sections: ToolboxConfigSectionSelection): Promise<string | null> => {
      const content = serializeConfig(sections);
      const fileName = defaultFileName();
      setBusy(true);
      try {
        if (isTauri()) {
          try {
            const { save } = await import('@tauri-apps/plugin-dialog');
            const selected = await save({
              defaultPath: fileName,
              filters: [{ name: 'JSON', extensions: ['json'] }],
            });
            if (!selected) return null;
            await toolboxWriteToolOutput(selected, content);
            return selected;
          } catch {
            // Native dialog unavailable — fall through to browser download.
          }
        }
        downloadViaBlob(content, fileName);
        return fileName;
      } finally {
        setBusy(false);
      }
    },
    [serializeConfig],
  );

  /** Parse and validate raw JSON text into a payload. */
  const parseConfigText = useCallback((text: string): ImportFileResult => {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, errors: ['invalid JSON'] };
    }
    const result = validateToolboxPayload(json);
    if (!result.ok) {
      return { ok: false, errors: result.errors };
    }
    return { ok: true, payload: result.data };
  }, []);

  /** Read a File object and validate its content. */
  const importConfigFromFile = useCallback(
    (file: File): Promise<ImportFileResult> =>
      new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const text = event.target?.result;
          if (typeof text !== 'string') {
            resolve({ ok: false, errors: ['failed to read file'] });
            return;
          }
          resolve(parseConfigText(text));
        };
        reader.onerror = () => resolve({ ok: false, errors: ['failed to read file'] });
        reader.readAsText(file);
      }),
    [parseConfigText],
  );

  /** Apply selected sections of a validated payload to the store. */
  const applyConfig = useCallback(
    (payload: ToolboxConfigPayload, sections: ToolboxConfigSectionSelection): number =>
      applyToolboxPayload(payload, sections),
    [],
  );

  return {
    busy,
    serializeConfig,
    exportConfig,
    parseConfigText,
    importConfigFromFile,
    applyConfig,
  };
}
