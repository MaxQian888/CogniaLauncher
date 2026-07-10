/**
 * iframe UI bridge protocol for CogniaLauncher plugins.
 *
 * Plugins whose tools declare `ui_mode = "iframe"` ship raw HTML that is rendered
 * inside a sandboxed iframe. The host injects a `window.cognia` bridge that talks to
 * the launcher over `postMessage` RPC. These types describe both the wire envelopes
 * and the `window.cognia` surface exposed to iframe UI authors.
 *
 * The SDK package (`plugin-sdk-ts/`) cannot import from this app-local module, so it
 * ships an ambient mirror (`plugin-sdk-ts/cognia-iframe.d.ts`). Keep the two in sync.
 */

// ============================================================================
// postMessage RPC envelopes
// ============================================================================

/** Request sent from the iframe to the host: `window.cognia.<ns>.<fn>(...)`. */
export interface CogniaRpcRequest {
  type: 'cognia-rpc';
  id: string;
  method: string;
  params?: Record<string, unknown>;
}

/** Response the host posts back for a {@link CogniaRpcRequest}. */
export interface CogniaRpcResponse {
  type: 'cognia-rpc-response';
  id: string;
  result?: unknown;
  error?: string;
}

/**
 * Host → iframe broadcast. Re-dispatched inside the iframe as a
 * `cognia:<name>` CustomEvent whose `detail` is {@link CogniaHostEvent.payload}.
 */
export interface CogniaHostEvent {
  type: 'cognia-event';
  name: string;
  payload?: unknown;
}

/** Any message that can cross the bridge in either direction. */
export type CogniaBridgeMessage =
  | CogniaRpcRequest
  | CogniaRpcResponse
  | CogniaHostEvent;

// ============================================================================
// UI effect results
// ============================================================================

export type CogniaUiResultStatus =
  | 'ok'
  | 'cancelled'
  | 'denied'
  | 'unavailable'
  | 'error';

/** Structured result returned by permission-gated `ui.*` bridge calls. */
export interface CogniaUiResult {
  effect: string;
  status: CogniaUiResultStatus;
  message?: string;
  data?: Record<string, unknown>;
}

/** Runtime context reported by `window.cognia.ui.getContext()`. */
export interface CogniaUiContext {
  locale: string;
  theme: 'dark' | 'light';
  windowEffect: string;
  desktop: boolean;
  inAppEffects: boolean;
}

export interface CogniaFileFilter {
  name: string;
  extensions: string[];
}

export interface CogniaFilePickerOptions {
  title?: string;
  defaultPath?: string;
  multiple?: boolean;
  filters?: CogniaFileFilter[];
}

export interface CogniaAssetResult {
  dataUrl: string;
  mimeType: string;
}

// ============================================================================
// window.cognia bridge surface (available inside iframe plugin UIs)
// ============================================================================

export interface CogniaIframeBridge {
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
    /** Request the host to close/reset the embedded tool view. */
    close(): Promise<CogniaUiResult>;
    /** Request the host to update the tool panel title. */
    setTitle(title: string): Promise<CogniaUiResult>;
    showToast(message: string, type?: string): Promise<{ ok: boolean }>;
    getContext(): Promise<CogniaUiContext>;
    toast(
      message: string,
      options?: { level?: 'info' | 'success' | 'warning' | 'error'; title?: string },
    ): Promise<CogniaUiResult>;
    navigate(path: string): Promise<CogniaUiResult>;
    confirm(message: string, options?: { title?: string }): Promise<CogniaUiResult>;
    pickFile(options?: CogniaFilePickerOptions): Promise<CogniaUiResult>;
    pickDirectory(options?: { title?: string; defaultPath?: string }): Promise<CogniaUiResult>;
    saveFile(options?: CogniaFilePickerOptions): Promise<CogniaUiResult>;
    openExternal(url: string): Promise<CogniaUiResult>;
    revealPath(path: string): Promise<CogniaUiResult>;
  };
  clipboard: {
    read(): Promise<{ text: string }>;
    write(text: string): Promise<{ ok: boolean }>;
  };
  asset: {
    read(path: string): Promise<CogniaAssetResult>;
  };
  callTool(entry: string, input: string): Promise<{ result: string }>;
  theme: {
    current(): Promise<{ mode: 'dark' | 'light' }>;
  };
}
