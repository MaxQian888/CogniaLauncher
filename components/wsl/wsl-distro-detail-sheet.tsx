'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { ExternalLink } from 'lucide-react';
import { WslDistroDetailPage } from '@/components/wsl/wsl-distro-detail-page';
import { useLocale } from '@/components/providers/locale-provider';
import { buildWslDistroHref } from '@/lib/wsl/workflow';
import type { WslDistroDetailPageProps } from '@/types/wsl';

export interface WslDistroDetailSheetProps
  extends Pick<WslDistroDetailPageProps, 'returnTo' | 'origin' | 'continueAction'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  distroName: string | null;
  /** Optional override for the deep-link URL. Defaults to /wsl/distro?name=... */
  detailHref?: string;
}

/**
 * Wraps `WslDistroDetailPage` in a right-anchored Sheet so the distro detail can appear
 * inline without losing the list context. The same component remains usable via the
 * `/wsl/distro` route for deep-linking; both surfaces render identical content.
 */
export function WslDistroDetailSheet({
  open,
  onOpenChange,
  distroName,
  returnTo,
  origin,
  continueAction,
  detailHref,
}: WslDistroDetailSheetProps) {
  const { t } = useLocale();

  // Keep `?detail=<name>` in the URL while the sheet is open so a refresh restores it.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!open || !distroName) return;
    const url = new URL(window.location.href);
    url.searchParams.set('detail', distroName);
    window.history.replaceState(null, '', url.toString());
    return () => {
      const next = new URL(window.location.href);
      next.searchParams.delete('detail');
      window.history.replaceState(null, '', next.toString());
    };
  }, [open, distroName]);

  const fallbackHref = distroName
    ? buildWslDistroHref(distroName, { origin: origin as never, continueAction: continueAction ?? null })
    : '/wsl';
  const resolvedHref = detailHref ?? fallbackHref;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto p-0 sm:max-w-2xl xl:max-w-3xl"
        data-testid="wsl-distro-detail-sheet"
      >
        <SheetHeader className="border-b">
          <SheetTitle>{t('wsl.detail.drawerTitle')}</SheetTitle>
          <SheetDescription className="sr-only">
            {distroName ? `Distribution ${distroName}` : 'Distribution detail'}
          </SheetDescription>
          {distroName && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="truncate text-sm font-medium">{distroName}</span>
              <Button asChild variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                <Link href={resolvedHref}>
                  <ExternalLink className="h-3 w-3" aria-hidden />
                  {t('wsl.detail.openInNewPage')}
                </Link>
              </Button>
            </div>
          )}
        </SheetHeader>
        {distroName && (
          <div className="px-1 pb-6" data-testid="wsl-distro-detail-sheet-body">
            <WslDistroDetailPage
              distroName={distroName}
              returnTo={returnTo}
              origin={origin}
              continueAction={continueAction}
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
