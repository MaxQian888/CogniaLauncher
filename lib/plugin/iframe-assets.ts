/**
 * Asset inlining helpers for plugin iframe UIs.
 *
 * Plugin iframe HTML runs under a strict CSP with no network access, so every
 * relative `src`/`href` must be rewritten to an inlined `data:` URL. These helpers
 * are shared between the host-side pre-render pass ({@link inlinePluginAssets}) and
 * the runtime `asset.read` bridge handler in `plugin-iframe-view.tsx`.
 */

export function isRelativeAssetPath(value: string): boolean {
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

export function normalizeAssetPath(value: string): string {
  let clean = value.split('#')[0]?.split('?')[0]?.trim() ?? '';
  if (clean.startsWith('./')) {
    clean = clean.slice(2);
  }
  return clean;
}

export function guessMimeType(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'js': return 'text/javascript';
    case 'css': return 'text/css';
    case 'json': return 'application/json';
    case 'svg': return 'image/svg+xml';
    case 'png': return 'image/png';
    case 'jpg':
    case 'jpeg': return 'image/jpeg';
    case 'gif': return 'image/gif';
    case 'webp': return 'image/webp';
    case 'woff': return 'font/woff';
    case 'woff2': return 'font/woff2';
    case 'ttf': return 'font/ttf';
    case 'ico': return 'image/x-icon';
    case 'html': return 'text/html';
    default: return 'application/octet-stream';
  }
}

export function bytesToDataUrl(bytes: number[], mimeType: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

export async function inlinePluginAssets(
  html: string,
  pluginId: string,
  getUiAsset: (pluginId: string, assetPath: string) => Promise<number[] | null>,
): Promise<string> {
  if (typeof DOMParser === 'undefined') {
    return html;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const selectors: Array<{ selector: string; attribute: 'src' | 'href' }> = [
    { selector: 'script[src]', attribute: 'src' },
    { selector: 'link[href]', attribute: 'href' },
    { selector: 'img[src]', attribute: 'src' },
    { selector: 'source[src]', attribute: 'src' },
    { selector: 'video[src]', attribute: 'src' },
    { selector: 'audio[src]', attribute: 'src' },
  ];
  const cache = new Map<string, string>();

  for (const { selector, attribute } of selectors) {
    const nodes = Array.from(doc.querySelectorAll(selector));
    for (const node of nodes) {
      const raw = node.getAttribute(attribute);
      if (!raw || !isRelativeAssetPath(raw)) {
        continue;
      }
      const normalizedPath = normalizeAssetPath(raw);
      if (!normalizedPath) {
        continue;
      }

      if (!cache.has(raw)) {
        const bytes = await getUiAsset(pluginId, normalizedPath);
        if (!bytes || bytes.length === 0) {
          continue;
        }
        cache.set(raw, bytesToDataUrl(bytes, guessMimeType(normalizedPath)));
      }

      const dataUrl = cache.get(raw);
      if (dataUrl) {
        node.setAttribute(attribute, dataUrl);
      }
    }
  }

  return doc.documentElement ? `<!DOCTYPE html>\n${doc.documentElement.outerHTML}` : html;
}
