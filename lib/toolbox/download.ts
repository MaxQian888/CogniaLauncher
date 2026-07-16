import { isTauri, toolboxWriteToolOutput } from '@/lib/tauri';

/** Trigger a browser download of `content` via a temporary object URL. */
export function downloadViaBlob(
  content: string,
  fileName: string,
  mimeType = 'application/json',
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface DownloadTextFileOptions {
  mimeType?: string;
  /** Native save-dialog filter name (desktop only). */
  filterName?: string;
  /** Native save-dialog filter extensions (desktop only). */
  filterExtensions?: string[];
}

/**
 * Save text content to a file. Desktop: native save dialog +
 * `toolbox_write_tool_output`; web (or when the dialog is unavailable):
 * Blob download. Returns the written path (desktop) or the file name
 * (web), or null when the user cancels the native dialog.
 */
export async function downloadTextFile(
  content: string,
  fileName: string,
  options: DownloadTextFileOptions = {},
): Promise<string | null> {
  const {
    mimeType = 'application/json',
    filterName = 'JSON',
    filterExtensions = ['json'],
  } = options;

  if (isTauri()) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const selected = await save({
        defaultPath: fileName,
        filters: [{ name: filterName, extensions: filterExtensions }],
      });
      if (!selected) return null;
      await toolboxWriteToolOutput(selected, content);
      return selected;
    } catch {
      // Native dialog unavailable — fall through to browser download.
    }
  }

  downloadViaBlob(content, fileName, mimeType);
  return fileName;
}

/** Trigger a download of an already-encoded `data:`/`blob:` URL. */
export function downloadDataUrl(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
