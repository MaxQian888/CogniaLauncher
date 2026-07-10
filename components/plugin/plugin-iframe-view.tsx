'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { useLocale } from '@/components/providers/locale-provider';
import { usePlugins } from '@/hooks/plugins/use-plugins';
import { isInternalNavigationPath } from '@/lib/plugin-navigation';
import { pluginGetUiEntry } from '@/lib/tauri';
import { writeClipboard, readClipboard } from '@/lib/clipboard';
import { AlertCircle, Shield } from 'lucide-react';
import { toast } from 'sonner';
import type { PluginUiEntry } from '@/types/plugin';
import type {
  CogniaRpcRequest,
  CogniaUiResult,
  CogniaUiResultStatus,
} from '@/types/plugin-bridge';
import {
  bytesToDataUrl,
  guessMimeType,
  inlinePluginAssets,
  normalizeAssetPath,
} from '@/lib/plugin/iframe-assets';

// ============================================================================
// Bridge script injected into the iframe srcdoc
// ============================================================================

const BRIDGE_SCRIPT = `
<script>
(function() {
  var _pending = {};
  var _nextId = 1;

  function rpc(method, params) {
    return new Promise(function(resolve, reject) {
      var id = 'rpc_' + (_nextId++);
      _pending[id] = { resolve: resolve, reject: reject };
      parent.postMessage({ type: 'cognia-rpc', id: id, method: method, params: params }, '*');
    });
  }

  window.addEventListener('message', function(e) {
    var msg = e.data;
    if (msg && msg.type === 'cognia-rpc-response' && _pending[msg.id]) {
      var p = _pending[msg.id];
      delete _pending[msg.id];
      if (msg.error) { p.reject(new Error(msg.error)); }
      else { p.resolve(msg.result); }
    }
    if (msg && msg.type === 'cognia-event') {
      window.dispatchEvent(new CustomEvent('cognia:' + msg.name, { detail: msg.payload }));
    }
  });

  window.cognia = {
    log: {
      info: function(m) { return rpc('log.info', { message: m }); },
      warn: function(m) { return rpc('log.warn', { message: m }); },
      error: function(m) { return rpc('log.error', { message: m }); },
      debug: function(m) { return rpc('log.debug', { message: m }); }
    },
    i18n: {
      translate: function(key, params) { return rpc('i18n.translate', { key: key, params: params }); },
      getLocale: function() { return rpc('i18n.getLocale', {}); }
    },
    ui: {
      close: function() { return rpc('ui.close', {}); },
      setTitle: function(title) { return rpc('ui.setTitle', { title: title }); },
      showToast: function(message, type) { return rpc('ui.showToast', { message: message, type: type }); },
      getContext: function() { return rpc('ui.getContext', {}); },
      toast: function(message, options) { return rpc('ui.toast', Object.assign({ message: message }, options || {})); },
      navigate: function(path) { return rpc('ui.navigate', { path: path }); },
      confirm: function(message, options) { return rpc('ui.confirm', Object.assign({ message: message }, options || {})); },
      pickFile: function(options) { return rpc('ui.pickFile', options || {}); },
      pickDirectory: function(options) { return rpc('ui.pickDirectory', options || {}); },
      saveFile: function(options) { return rpc('ui.saveFile', options || {}); },
      openExternal: function(url) { return rpc('ui.openExternal', { url: url }); },
      revealPath: function(path) { return rpc('ui.revealPath', { path: path }); }
    },
    clipboard: {
      read: function() { return rpc('clipboard.read', {}); },
      write: function(text) { return rpc('clipboard.write', { text: text }); }
    },
    asset: {
      read: function(path) { return rpc('asset.read', { path: path }); }
    },
    callTool: function(entry, input) { return rpc('callTool', { entry: entry, input: input }); },
    theme: {
      current: function() { return rpc('theme.current', {}); }
    }
  };

  function isRelativeAssetPath(value) {
    if (!value) return false;
    return !(
      value.startsWith('http://') ||
      value.startsWith('https://') ||
      value.startsWith('data:') ||
      value.startsWith('blob:') ||
      value.startsWith('mailto:') ||
      value.startsWith('javascript:') ||
      value.startsWith('#') ||
      value.startsWith('/')
    );
  }

  function normalizeAssetPath(value) {
    if (!value) return '';
    var clean = value.split('#')[0].split('?')[0].trim();
    if (clean.startsWith('./')) clean = clean.slice(2);
    return clean;
  }

  async function hydrateAssets() {
    var selectors = ['script[src]', 'link[href]', 'img[src]', 'source[src]', 'video[src]', 'audio[src]'];
    for (var i = 0; i < selectors.length; i++) {
      var nodes = document.querySelectorAll(selectors[i]);
      for (var j = 0; j < nodes.length; j++) {
        var node = nodes[j];
        var attr = node.hasAttribute('src') ? 'src' : 'href';
        var raw = node.getAttribute(attr);
        if (!raw || !isRelativeAssetPath(raw)) continue;
        var path = normalizeAssetPath(raw);
        if (!path) continue;
        try {
          var result = await window.cognia.asset.read(path);
          if (result && result.dataUrl) {
            node.setAttribute(attr, result.dataUrl);
          }
        } catch (err) {
          console.warn('[cognia bridge] failed to hydrate asset:', path, err);
        }
      }
    }
  }

  document.addEventListener('DOMContentLoaded', function() {
    hydrateAssets();
  });
})();
</script>
`;

const CSP_META = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' data: blob:; style-src \'unsafe-inline\' data: blob:; img-src data: blob:; font-src data: blob:;">';

// ============================================================================
// Component
// ============================================================================

interface PluginIframeViewProps {
  pluginId: string;
  toolEntry: string;
  className?: string;
  onStateChange?: (state: 'loading' | 'success' | 'error', message?: string) => void;
  /** Invoked when the plugin calls `window.cognia.ui.close()`. */
  onClose?: () => void;
  /** Invoked when the plugin calls `window.cognia.ui.setTitle(title)`. */
  onTitleChange?: (title: string) => void;
}

export function PluginIframeView({
  pluginId,
  toolEntry,
  className,
  onStateChange,
  onClose,
  onTitleChange,
}: PluginIframeViewProps) {
  const { t } = useLocale();
  const router = useRouter();
  const { callTool, getLocales, translatePluginKey, getUiAsset } = usePlugins();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [entry, setEntry] = useState<PluginUiEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);

  // Load the iframe entry HTML
  useEffect(() => {
    let cancelled = false;

    pluginGetUiEntry(pluginId)
      .then(async (data) => {
        if (!cancelled) {
          const html = await inlinePluginAssets(data.html, pluginId, getUiAsset);
          setEntry({ ...data, html });
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError((e as Error).message ?? String(e));
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [pluginId, getUiAsset]);

  // Handle postMessage from iframe
  const handleMessage = useCallback(
    async (event: MessageEvent) => {
      const msg = event.data as CogniaRpcRequest | undefined;
      if (!msg || msg.type !== 'cognia-rpc' || !msg.id || !msg.method) return;

      const iframe = iframeRef.current;
      if (!iframe?.contentWindow || event.source !== iframe.contentWindow) return;

      const respond = (result?: unknown, error?: string) => {
        iframe.contentWindow?.postMessage(
          { type: 'cognia-rpc-response', id: msg.id, result, error },
          '*',
        );
      };

      const params: Record<string, unknown> = msg.params ?? {};
      const strParam = (key: string, fallback = ''): string => {
        const value = params[key];
        return typeof value === 'string' ? value : fallback;
      };

      const permissions = entry?.permissions ?? [];
      const hasPermission = (permission: string) => permissions.includes(permission);
      const makeUiResult = (
        effect: string,
        status: CogniaUiResultStatus,
        data?: Record<string, unknown>,
        message?: string,
      ): CogniaUiResult => ({ effect, status, ...(message ? { message } : {}), ...(data ? { data } : {}) });

      try {
        switch (msg.method) {
          // Logging — always allowed
          case 'log.info':
          case 'log.warn':
          case 'log.error':
          case 'log.debug':
            console.log(`[plugin:${pluginId}] ${msg.method}:`, params.message);
            respond({ ok: true });
            break;

          // i18n — always allowed
          case 'i18n.getLocale': {
            respond({ locale: document.documentElement.lang || 'en' });
            break;
          }
          case 'i18n.translate': {
            const locales = await getLocales(pluginId);
            const locale = document.documentElement.lang || 'en';
            const translateParams =
              params.params && typeof params.params === 'object'
                ? (params.params as Record<string, string>)
                : undefined;
            const text = translatePluginKey(locales, locale, strParam('key'), translateParams);
            respond({ text });
            break;
          }

          // UI controls — always allowed
          case 'ui.close':
            onClose?.();
            respond(makeUiResult('close', 'ok'));
            break;
          case 'ui.setTitle': {
            const nextTitle = strParam('title');
            setTitle(nextTitle || null);
            onTitleChange?.(nextTitle);
            respond(makeUiResult('set-title', 'ok'));
            break;
          }
          case 'ui.showToast':
            toast(strParam('message'));
            respond({ ok: true });
            break;
          case 'ui.getContext': {
            const isDark = document.documentElement.classList.contains('dark');
            respond({
              locale: document.documentElement.lang || 'en',
              theme: isDark ? 'dark' : 'light',
              windowEffect: document.documentElement.getAttribute('data-window-effect') ?? 'auto',
              desktop: true,
              inAppEffects: true,
            });
            break;
          }
          case 'ui.toast': {
            if (!hasPermission('ui_feedback')) {
              respond(makeUiResult('toast', 'denied', undefined, 'ui_feedback permission not granted'));
              break;
            }
            const level = strParam('level', 'info');
            const message = strParam('message');
            if (level === 'success') {
              toast.success(message);
            } else if (level === 'warning') {
              toast.warning(message);
            } else if (level === 'error') {
              toast.error(message);
            } else {
              toast.info(message);
            }
            respond(makeUiResult('toast', 'ok'));
            break;
          }
          case 'ui.navigate': {
            if (!hasPermission('ui_navigation')) {
              respond(makeUiResult('navigate', 'denied', undefined, 'ui_navigation permission not granted'));
              break;
            }
            const path = strParam('path');
            if (!isInternalNavigationPath(path)) {
              respond(makeUiResult('navigate', 'error', undefined, "internal navigation paths must start with '/'."));
              break;
            }
            router.push(path);
            respond(makeUiResult('navigate', 'ok'));
            break;
          }
          case 'ui.confirm': {
            if (!hasPermission('ui_dialog')) {
              respond(makeUiResult('confirm', 'denied', undefined, 'ui_dialog permission not granted'));
              break;
            }
            const dialogModule = await import('@tauri-apps/plugin-dialog').catch(() => null);
            if (!dialogModule?.confirm) {
              respond(makeUiResult('confirm', 'unavailable', undefined, 'dialog host is unavailable'));
              break;
            }
            const confirmed = await dialogModule.confirm(strParam('message'), strParam('title') || undefined);
            respond(makeUiResult('confirm', confirmed ? 'ok' : 'cancelled', { confirmed }));
            break;
          }
          case 'ui.pickFile': {
            if (!hasPermission('ui_file_picker')) {
              respond(makeUiResult('pick-file', 'denied', undefined, 'ui_file_picker permission not granted'));
              break;
            }
            const dialogModule = await import('@tauri-apps/plugin-dialog').catch(() => null);
            if (!dialogModule?.open) {
              respond(makeUiResult('pick-file', 'unavailable', undefined, 'dialog host is unavailable'));
              break;
            }
            const selected = await dialogModule.open({
              title: strParam('title') || undefined,
              defaultPath: strParam('defaultPath') || undefined,
              multiple: Boolean(params.multiple),
              filters: Array.isArray(params.filters) ? params.filters : undefined,
            });
            if (!selected || (Array.isArray(selected) && selected.length === 0)) {
              respond(makeUiResult('pick-file', 'cancelled'));
              break;
            }
            const paths = Array.isArray(selected) ? selected : [selected];
            respond(makeUiResult('pick-file', 'ok', { paths }));
            break;
          }
          case 'ui.pickDirectory': {
            if (!hasPermission('ui_file_picker')) {
              respond(makeUiResult('pick-directory', 'denied', undefined, 'ui_file_picker permission not granted'));
              break;
            }
            const dialogModule = await import('@tauri-apps/plugin-dialog').catch(() => null);
            if (!dialogModule?.open) {
              respond(makeUiResult('pick-directory', 'unavailable', undefined, 'dialog host is unavailable'));
              break;
            }
            const selected = await dialogModule.open({
              title: strParam('title') || undefined,
              defaultPath: strParam('defaultPath') || undefined,
              directory: true,
              multiple: false,
            });
            if (!selected || Array.isArray(selected)) {
              respond(makeUiResult('pick-directory', 'cancelled'));
              break;
            }
            respond(makeUiResult('pick-directory', 'ok', { path: selected }));
            break;
          }
          case 'ui.saveFile': {
            if (!hasPermission('ui_file_picker')) {
              respond(makeUiResult('save-file', 'denied', undefined, 'ui_file_picker permission not granted'));
              break;
            }
            const dialogModule = await import('@tauri-apps/plugin-dialog').catch(() => null);
            if (!dialogModule?.save) {
              respond(makeUiResult('save-file', 'unavailable', undefined, 'dialog host is unavailable'));
              break;
            }
            const selected = await dialogModule.save({
              title: strParam('title') || undefined,
              defaultPath: strParam('defaultPath') || undefined,
              filters: Array.isArray(params.filters) ? params.filters : undefined,
            });
            if (!selected) {
              respond(makeUiResult('save-file', 'cancelled'));
              break;
            }
            respond(makeUiResult('save-file', 'ok', { path: selected }));
            break;
          }
          case 'ui.openExternal': {
            if (!hasPermission('ui_navigation')) {
              respond(makeUiResult('open-external', 'denied', undefined, 'ui_navigation permission not granted'));
              break;
            }
            const openerModule = await import('@tauri-apps/plugin-opener').catch(() => null);
            const url = strParam('url');
            if (!openerModule?.openUrl || !url) {
              respond(makeUiResult('open-external', 'unavailable', undefined, 'external opener is unavailable'));
              break;
            }
            await openerModule.openUrl(url);
            respond(makeUiResult('open-external', 'ok'));
            break;
          }
          case 'ui.revealPath': {
            if (!hasPermission('ui_navigation')) {
              respond(makeUiResult('reveal-path', 'denied', undefined, 'ui_navigation permission not granted'));
              break;
            }
            const openerModule = await import('@tauri-apps/plugin-opener').catch(() => null);
            const path = strParam('path');
            if (!openerModule?.revealItemInDir || !path) {
              respond(makeUiResult('reveal-path', 'unavailable', undefined, 'path reveal is unavailable'));
              break;
            }
            await openerModule.revealItemInDir(path);
            respond(makeUiResult('reveal-path', 'ok', { path }));
            break;
          }

          // Clipboard — permission-gated
          case 'clipboard.read':
            if (!permissions.includes('clipboard')) {
              respond(undefined, 'clipboard permission not granted');
            } else {
              const text = await readClipboard();
              respond({ text });
            }
            break;
          case 'clipboard.write':
            if (!permissions.includes('clipboard')) {
              respond(undefined, 'clipboard permission not granted');
            } else {
              await writeClipboard(strParam('text'));
              respond({ ok: true });
            }
            break;

          case 'asset.read': {
            const path = normalizeAssetPath(strParam('path'));
            if (!path) {
              respond(undefined, 'asset path is required');
              break;
            }
            const bytes = await getUiAsset(pluginId, path);
            if (!bytes || bytes.length === 0) {
              respond(undefined, `asset not found: ${path}`);
              break;
            }
            const mimeType = guessMimeType(path);
            respond({
              dataUrl: bytesToDataUrl(bytes, mimeType),
              mimeType,
            });
            break;
          }

          // Call back into WASM
          case 'callTool': {
            const result = await callTool(pluginId, strParam('entry') || toolEntry, strParam('input'));
            respond({ result });
            break;
          }

          // Theme info — always allowed
          case 'theme.current': {
            const isDark = document.documentElement.classList.contains('dark');
            respond({ mode: isDark ? 'dark' : 'light' });
            break;
          }

          default:
            respond(undefined, `Unknown method: ${msg.method}`);
        }
      } catch (e) {
        respond(undefined, (e as Error).message ?? String(e));
      }
    },
    [pluginId, toolEntry, entry, callTool, getLocales, translatePluginKey, getUiAsset, router, onClose, onTitleChange],
  );

  useEffect(() => {
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [handleMessage]);

  useEffect(() => {
    if (loading) {
      onStateChange?.('loading');
      return;
    }

    if (error || !entry) {
      onStateChange?.('error', error ?? t('toolbox.plugin.iframeError'));
      return;
    }

    onStateChange?.('success');
  }, [entry, error, loading, onStateChange, t]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !entry) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>{error ?? t('toolbox.plugin.iframeError')}</AlertDescription>
      </Alert>
    );
  }

  // Inject CSP and bridge script into HTML
  const srcdoc = entry.html.replace(
    /<head[^>]*>/i,
    (match) => `${match}\n${CSP_META}\n${BRIDGE_SCRIPT}\n`,
  );

  return (
    <div className={className}>
      <div className="flex items-center gap-2 mb-2">
        <Badge variant="outline" className="text-[10px] gap-1">
          <Shield className="h-2.5 w-2.5" />
          {t('toolbox.plugin.iframeSandboxed')}
        </Badge>
        {title ? (
          <span className="truncate text-sm font-medium text-foreground">{title}</span>
        ) : null}
      </div>
      <iframe
        ref={iframeRef}
        srcDoc={srcdoc}
        sandbox="allow-scripts"
        className="rounded-md border bg-background"
        style={{
          width: '100%',
          maxWidth: entry.width > 0 ? `${entry.width}px` : undefined,
          height: entry.height > 0 ? `${entry.height}px` : '60vh',
          minHeight: 400,
          resize: entry.resizable ? 'vertical' : 'none',
          overflow: 'hidden',
        }}
        title={title ?? `Plugin: ${pluginId}`}
      />
    </div>
  );
}
