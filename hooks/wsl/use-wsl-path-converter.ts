'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWslStore, type WslPathConvertDirection, type WslPathConvertEntry } from '@/lib/stores/wsl';

export type { WslPathConvertDirection, WslPathConvertEntry };

export interface UseWslPathConverterOptions {
  /**
   * Wraps `useWsl().convertPath`. Passed in to keep this hook decoupled from the heavy `useWsl`
   * orchestrator and friendly to testing.
   */
  convertPath: (path: string, distro?: string, toWindows?: boolean) => Promise<string>;
  /** Debounce ms for live conversion (default 300). */
  debounceMs?: number;
  /** Default distro context for the underlying tauri call. */
  distro?: string;
}

export interface UseWslPathConverterResult {
  /** Most recent successful conversion output for the current input. */
  output: string;
  /** Mirror of the current input (may be controlled externally too). */
  input: string;
  direction: WslPathConvertDirection;
  status: 'idle' | 'converting' | 'success' | 'error';
  error: string | null;
  history: WslPathConvertEntry[];
  setInput: (next: string) => void;
  setDirection: (next: WslPathConvertDirection) => void;
  toggleDirection: () => void;
  /** Fire-and-await a conversion; resolves to the output string or null on failure. */
  convert: (override?: { input?: string; direction?: WslPathConvertDirection }) => Promise<string | null>;
  applyHistoryEntry: (entry: WslPathConvertEntry) => void;
  clearHistory: () => void;
}

function oppositeDirection(direction: WslPathConvertDirection): WslPathConvertDirection {
  return direction === 'win-to-wsl' ? 'wsl-to-win' : 'win-to-wsl';
}

export function useWslPathConverter({
  convertPath,
  debounceMs = 300,
  distro,
}: UseWslPathConverterOptions): UseWslPathConverterResult {
  const history = useWslStore((state) => state.pathConvertHistory);
  const addPathConvertEntry = useWslStore((state) => state.addPathConvertEntry);
  const clearPathConvertHistory = useWslStore((state) => state.clearPathConvertHistory);

  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [direction, setDirection] = useState<WslPathConvertDirection>('win-to-wsl');
  const [status, setStatus] = useState<'idle' | 'converting' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const performConversion = useCallback(
    async (rawInput: string, dir: WslPathConvertDirection): Promise<string | null> => {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        setOutput('');
        setStatus('idle');
        setError(null);
        return null;
      }
      const requestId = ++requestIdRef.current;
      setStatus('converting');
      setError(null);
      try {
        const toWindows = dir === 'wsl-to-win';
        const result = await convertPath(trimmed, distro, toWindows);
        if (requestId !== requestIdRef.current) return null;
        setOutput(result);
        setStatus('success');
        addPathConvertEntry({ input: trimmed, output: result, direction: dir });
        return result;
      } catch (err) {
        if (requestId !== requestIdRef.current) return null;
        setStatus('error');
        setError(err instanceof Error ? err.message : String(err));
        setOutput('');
        return null;
      }
    },
    [addPathConvertEntry, convertPath, distro],
  );

  // Reset the conversion outputs synchronously when the input is emptied.
  // Adjust-during-render (guarded by the previous value) instead of a
  // synchronous setState inside the debounce effect below.
  const [lastInput, setLastInput] = useState(input);
  if (lastInput !== input) {
    setLastInput(input);
    if (!input.trim()) {
      setOutput('');
      setStatus('idle');
      setError(null);
    }
  }

  // Debounced live conversion as the user types or flips direction.
  useEffect(() => {
    if (pendingRef.current) {
      clearTimeout(pendingRef.current);
      pendingRef.current = null;
    }
    if (!input.trim()) return;
    pendingRef.current = setTimeout(() => {
      void performConversion(input, direction);
    }, debounceMs);
    return () => {
      if (pendingRef.current) {
        clearTimeout(pendingRef.current);
        pendingRef.current = null;
      }
    };
  }, [debounceMs, direction, input, performConversion]);

  const convert = useCallback(
    (override?: { input?: string; direction?: WslPathConvertDirection }) => {
      const nextInput = override?.input ?? input;
      const nextDirection = override?.direction ?? direction;
      return performConversion(nextInput, nextDirection);
    },
    [direction, input, performConversion],
  );

  const toggleDirection = useCallback(() => {
    setDirection((prev) => oppositeDirection(prev));
  }, []);

  const applyHistoryEntry = useCallback((entry: WslPathConvertEntry) => {
    setDirection(entry.direction);
    setInput(entry.input);
    setOutput(entry.output);
    setStatus('success');
    setError(null);
  }, []);

  const clearHistory = useCallback(() => {
    clearPathConvertHistory();
  }, [clearPathConvertHistory]);

  return useMemo(
    () => ({
      output,
      input,
      direction,
      status,
      error,
      history,
      setInput,
      setDirection,
      toggleDirection,
      convert,
      applyHistoryEntry,
      clearHistory,
    }),
    [applyHistoryEntry, clearHistory, convert, direction, error, history, input, output, status, toggleDirection],
  );
}
