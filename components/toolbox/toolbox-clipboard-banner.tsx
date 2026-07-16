'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardCheck, X } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/components/providers/locale-provider';
import { useClipboardDetect } from '@/hooks/toolbox/use-clipboard-detect';
import { useToolboxStore } from '@/lib/stores/toolbox';
import { getToolboxDetailPath } from '@/lib/toolbox-route';
import type { UnifiedTool } from '@/types/toolbox-runtime';

interface ToolboxClipboardBannerProps {
  allTools: UnifiedTool[];
}

/**
 * Opt-in clipboard smart-detection surface: a one-time discovery hint while
 * the feature is off, and a dismissible suggestion banner while it is on.
 * Nothing auto-navigates — the user always clicks a suggested tool.
 */
export function ToolboxClipboardBanner({ allTools }: ToolboxClipboardBannerProps) {
  const { t } = useLocale();
  const router = useRouter();
  const enabled = useToolboxStore((s) => s.clipboardDetectionEnabled);
  const hintDismissed = useToolboxStore((s) => s.clipboardHintDismissed);
  const setEnabled = useToolboxStore((s) => s.setClipboardDetectionEnabled);
  const dismissHint = useToolboxStore((s) => s.dismissClipboardHint);
  const setPendingToolInput = useToolboxStore((s) => s.setPendingToolInput);

  const { suggestion, dismiss } = useClipboardDetect(enabled, allTools);

  const openWithTool = useCallback(
    (toolId: string) => {
      if (!suggestion) return;
      const match = suggestion.suggestions.find((entry) => entry.toolId === toolId);
      setPendingToolInput({
        targetToolId: toolId,
        payload: suggestion.payload,
        dataType: match?.dataType,
        sourceToolId: null,
        ts: Date.now(),
      });
      dismiss();
      router.push(getToolboxDetailPath(toolId));
    },
    [dismiss, router, setPendingToolInput, suggestion],
  );

  if (!enabled) {
    if (hintDismissed) return null;
    return (
      <Alert data-testid="toolbox-clipboard-hint">
        <ClipboardCheck className="h-4 w-4" />
        <AlertTitle>{t('toolbox.clipboard.hintTitle')}</AlertTitle>
        <AlertDescription>
          <div className="space-y-2">
            <p>{t('toolbox.clipboard.hintDesc')}</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                data-testid="toolbox-clipboard-enable"
                onClick={() => {
                  setEnabled(true);
                  dismissHint();
                }}
              >
                {t('toolbox.clipboard.enable')}
              </Button>
              <Button size="sm" variant="ghost" onClick={dismissHint}>
                {t('toolbox.clipboard.notNow')}
              </Button>
            </div>
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  if (!suggestion) return null;

  const suggestedTools = suggestion.suggestions
    .map((entry) => allTools.find((tool) => tool.id === entry.toolId))
    .filter((tool): tool is UnifiedTool => Boolean(tool))
    .slice(0, 4);
  if (suggestedTools.length === 0) return null;

  const topType = suggestion.suggestions[0]?.dataType ?? 'text';

  return (
    <Alert data-testid="toolbox-clipboard-suggestion">
      <ClipboardCheck className="h-4 w-4" />
      <AlertTitle className="flex items-center justify-between">
        {t('toolbox.clipboard.suggestionTitle', { type: topType })}
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('toolbox.clipboard.dismiss')}
          data-testid="toolbox-clipboard-dismiss"
          onClick={dismiss}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </AlertTitle>
      <AlertDescription>
        <div className="flex flex-wrap items-center gap-2">
          {suggestedTools.map((tool) => (
            <Button
              key={tool.id}
              size="sm"
              variant="outline"
              data-testid={`toolbox-clipboard-open-${tool.id}`}
              onClick={() => openWithTool(tool.id)}
            >
              {tool.name}
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => setEnabled(false)}
          >
            {t('toolbox.clipboard.disable')}
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}
