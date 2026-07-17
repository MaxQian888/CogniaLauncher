'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { readClipboard } from '@/lib/clipboard';
import { suggestToolsForInput } from '@/lib/toolbox/smart-detect';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolSuggestion } from '@/types/toolbox';
import type { ClipboardDetectSuggestion, UnifiedTool } from '@/types/toolbox-runtime';

/**
 * Opt-in proactive clipboard smart-detection (DevToys model, without
 * auto-navigation): while enabled AND the hosting page is mounted, each
 * window focus reads the clipboard, classifies it, and surfaces matching
 * tools as a dismissible suggestion. Identical clipboard content is never
 * re-suggested (including after dismissal). Read failures (permission
 * denied, empty clipboard) are silently ignored — never surfaced as errors.
 */
export function useClipboardDetect(enabled: boolean, tools: readonly UnifiedTool[]) {
  const [suggestion, setSuggestion] = useState<ClipboardDetectSuggestion | null>(null);
  // Last content we acted on (suggested OR dismissed) — never re-suggest it.
  const seenContentRef = useRef<string | null>(null);
  const toolsRef = useRef(tools);

  useEffect(() => {
    toolsRef.current = tools;
  }, [tools]);

  const dismiss = useCallback(() => {
    setSuggestion(null);
  }, []);

  useEffect(() => {
    if (!enabled) {
      // Deferred so the effect body performs no synchronous state update.
      const timer = setTimeout(() => setSuggestion(null), 0);
      return () => clearTimeout(timer);
    }

    let cancelled = false;

    const check = async () => {
      let text: string | null = null;
      try {
        text = await readClipboard();
      } catch {
        return; // clipboard unavailable/denied — stay quiet
      }
      if (cancelled || !text) return;
      const trimmed = text.trim();
      if (
        !trimmed
        || trimmed.length > TOOLBOX_LIMITS.detectScanChars
        || trimmed === seenContentRef.current
      ) {
        return;
      }
      seenContentRef.current = trimmed;
      const suggestions: ToolSuggestion[] = suggestToolsForInput(trimmed, toolsRef.current);
      if (suggestions.length === 0) return;
      setSuggestion({ payload: trimmed, suggestions });
    };

    const onFocus = () => {
      void check();
    };

    window.addEventListener('focus', onFocus);
    void check(); // also check when detection turns on / page mounts
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled]);

  return { suggestion, dismiss };
}
