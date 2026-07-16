import { isTauri } from '@/lib/tauri';
import { getToolboxDetailPath } from '@/lib/toolbox-route';
import { useToolboxStore } from '@/lib/stores/toolbox';

export const TOOLBOX_OVERLAY_WINDOW_LABEL = 'toolbox-overlay';

/** Marker query param that switches AppShell into the chrome-less compact layout. */
export const COMPACT_OVERLAY_PARAM = 'compact';

const DEFAULT_OVERLAY_TOOL_ID = 'builtin:json-formatter';

function resolveOverlayToolId(): string {
  const state = useToolboxStore.getState();
  return state.activeToolId ?? state.recentTools[0]?.id ?? DEFAULT_OVERLAY_TOOL_ID;
}

function buildOverlayUrl(toolId: string): string {
  const path = getToolboxDetailPath(toolId);
  return `${path}${path.includes('?') ? '&' : '?'}${COMPACT_OVERLAY_PARAM}=1`;
}

/**
 * Toggle the always-on-top compact overlay window (DevToys' Compact Overlay
 * model): a single reusable secondary window hosting one tool with collapsed
 * chrome. Create-once, then show/hide — closing means hiding. Desktop only.
 * Returns false when unavailable (web mode or window API failure).
 */
export async function toggleToolboxOverlay(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    const existing = await WebviewWindow.getByLabel(TOOLBOX_OVERLAY_WINDOW_LABEL);
    if (existing) {
      const visible = await existing.isVisible();
      if (visible) {
        await existing.hide();
      } else {
        await existing.show();
        await existing.setFocus();
      }
      return true;
    }

    // The overlay's own compact header offers hide (its "close"); if the OS
    // destroys the window (e.g. Alt+F4), the next toggle simply recreates it.
    new WebviewWindow(TOOLBOX_OVERLAY_WINDOW_LABEL, {
      url: buildOverlayUrl(resolveOverlayToolId()),
      title: 'Cognia Toolbox',
      width: 520,
      height: 640,
      minWidth: 380,
      minHeight: 420,
      alwaysOnTop: true,
      skipTaskbar: true,
      decorations: false,
    });
    return true;
  } catch {
    return false;
  }
}
