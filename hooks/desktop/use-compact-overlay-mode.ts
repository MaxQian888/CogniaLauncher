'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { COMPACT_OVERLAY_PARAM } from '@/lib/toolbox/compact-overlay';

const COMPACT_SESSION_KEY = 'cognia-compact-overlay';

function subscribeNoop(): () => void {
  return () => {};
}

function readCompactSnapshot(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.get(COMPACT_OVERLAY_PARAM) === '1') return true;
  // In-overlay navigation (e.g. send-to) drops the query param; the sticky
  // session flag keeps this webview in compact mode for its lifetime.
  return sessionStorage.getItem(COMPACT_SESSION_KEY) === '1';
}

/**
 * True when this webview is the toolbox compact overlay window (entered via
 * `?compact=1`). Server snapshot is false; useSyncExternalStore reconciles
 * the client value on hydration without a set-state-in-effect.
 */
export function useCompactOverlayMode(): boolean {
  const isCompact = useSyncExternalStore(subscribeNoop, readCompactSnapshot, () => false);

  useEffect(() => {
    if (isCompact) {
      sessionStorage.setItem(COMPACT_SESSION_KEY, '1');
    }
  }, [isCompact]);

  return isCompact;
}
