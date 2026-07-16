'use client';

import { useCallback } from 'react';
import { Pin, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/components/providers/locale-provider';
import { isTauri } from '@/lib/platform';

/**
 * Slim titlebar for the always-on-top toolbox compact overlay window:
 * a drag region, a pinned indicator, and a hide control ("closing" the
 * overlay hides it so the next hotkey toggle is instant).
 */
export function CompactOverlayHeader() {
  const { t } = useLocale();

  const handleHide = useCallback(async () => {
    if (!isTauri()) return;
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().hide();
  }, []);

  return (
    <header
      data-tauri-drag-region
      data-testid="compact-overlay-header"
      className="flex h-9 shrink-0 items-center gap-2 border-b bg-sidebar/60 px-3"
    >
      <Pin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span data-tauri-drag-region className="flex-1 truncate text-xs font-medium">
        {t('toolbox.overlay.title')}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={handleHide}
        data-testid="compact-overlay-hide"
      >
        <Minus className="h-3.5 w-3.5" />
        <span className="sr-only">{t('toolbox.overlay.hide')}</span>
      </Button>
    </header>
  );
}
