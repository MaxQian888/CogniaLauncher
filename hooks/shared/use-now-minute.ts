'use client';

import { useSyncExternalStore } from 'react';

/**
 * Minute-granular "current time" as an external store, so components can
 * derive time-window stats (e.g. "used in the last 7 days") without calling
 * the impure Date.now() during render. getSnapshot reads a cached module
 * value (pure); a shared interval advances it and notifies subscribers, so
 * derived figures also refresh as time passes.
 */

const MINUTE_MS = 60_000;

function currentMinute(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

// Module initialization happens outside render, so the impure read is allowed.
let nowMinute = currentMinute();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) {
    timer = setInterval(() => {
      const next = currentMinute();
      if (next !== nowMinute) {
        nowMinute = next;
        for (const notify of listeners) notify();
      }
    }, MINUTE_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot(): number {
  return nowMinute;
}

/** Returns the current epoch time in ms, rounded down to the minute. */
export function useNowMinute(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
