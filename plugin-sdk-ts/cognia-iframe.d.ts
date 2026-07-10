/**
 * Ambient typings for the `window.cognia` iframe UI bridge.
 *
 * These are for plugins whose tools declare `ui_mode = "iframe"` and ship raw HTML.
 * That HTML runs inside a sandboxed iframe where the host injects a `window.cognia`
 * object that talks to the launcher over postMessage RPC.
 *
 * IMPORTANT: this is a DIFFERENT surface from the WASM `cognia` namespace exported
 * by `@cognia/plugin-sdk` (which runs inside the Extism WASM module). Iframe UI code
 * uses `window.cognia`; WASM tool code uses `import { cognia } from '@cognia/plugin-sdk'`.
 *
 * To get typings in an iframe UI, add this file to your tsconfig `include`, or add
 * `/// <reference types="@cognia/plugin-sdk/cognia-iframe" />` to your entry.
 *
 * Kept in sync with the host implementation and `types/plugin-bridge.ts`.
 */

interface CogniaIframeUiResult {
  effect: string;
  status: 'ok' | 'cancelled' | 'denied' | 'unavailable' | 'error';
  message?: string;
  data?: Record<string, unknown>;
}

interface CogniaIframeUiContext {
  locale: string;
  theme: 'dark' | 'light';
  windowEffect: string;
  desktop: boolean;
  inAppEffects: boolean;
}

interface CogniaIframeFileFilter {
  name: string;
  extensions: string[];
}

interface CogniaIframeFilePickerOptions {
  title?: string;
  defaultPath?: string;
  multiple?: boolean;
  filters?: CogniaIframeFileFilter[];
}

interface CogniaIframeAssetResult {
  dataUrl: string;
  mimeType: string;
}

interface CogniaIframeBridge {
  log: {
    info(message: unknown): Promise<{ ok: boolean }>;
    warn(message: unknown): Promise<{ ok: boolean }>;
    error(message: unknown): Promise<{ ok: boolean }>;
    debug(message: unknown): Promise<{ ok: boolean }>;
  };
  i18n: {
    translate(key: string, params?: Record<string, string>): Promise<{ text: string }>;
    getLocale(): Promise<{ locale: string }>;
  };
  ui: {
    /** Ask the host to close/reset the embedded tool view. */
    close(): Promise<CogniaIframeUiResult>;
    /** Ask the host to update the tool panel title. */
    setTitle(title: string): Promise<CogniaIframeUiResult>;
    showToast(message: string, type?: string): Promise<{ ok: boolean }>;
    getContext(): Promise<CogniaIframeUiContext>;
    toast(
      message: string,
      options?: { level?: 'info' | 'success' | 'warning' | 'error'; title?: string },
    ): Promise<CogniaIframeUiResult>;
    navigate(path: string): Promise<CogniaIframeUiResult>;
    confirm(message: string, options?: { title?: string }): Promise<CogniaIframeUiResult>;
    pickFile(options?: CogniaIframeFilePickerOptions): Promise<CogniaIframeUiResult>;
    pickDirectory(options?: { title?: string; defaultPath?: string }): Promise<CogniaIframeUiResult>;
    saveFile(options?: CogniaIframeFilePickerOptions): Promise<CogniaIframeUiResult>;
    openExternal(url: string): Promise<CogniaIframeUiResult>;
    revealPath(path: string): Promise<CogniaIframeUiResult>;
  };
  clipboard: {
    read(): Promise<{ text: string }>;
    write(text: string): Promise<{ ok: boolean }>;
  };
  asset: {
    read(path: string): Promise<CogniaIframeAssetResult>;
  };
  /** Re-enter the plugin's WASM tool with a fresh input string. */
  callTool(entry: string, input: string): Promise<{ result: string }>;
  theme: {
    current(): Promise<{ mode: 'dark' | 'light' }>;
  };
}

interface Window {
  cognia: CogniaIframeBridge;
}
