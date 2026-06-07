'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/components/providers/locale-provider';
import { CheckCircle, Pin, EyeOff, XCircle, X } from 'lucide-react';
import type { BatchUpdateSummaryCardProps } from '@/types/packages';

/**
 * winget-style categorized batch-update summary: tells the user exactly why
 * each package was (or was not) acted on — updated / pinned / ignored /
 * already latest / failed — instead of a bare success count.
 */
export function BatchUpdateSummaryCard({
  summary,
  onDismiss,
}: BatchUpdateSummaryCardProps) {
  const { t } = useLocale();

  const pinnedTotal =
    summary.pinnedSoft + summary.pinnedBlocked + summary.pinnedGated;

  return (
    <Card data-testid="batch-update-summary">
      <CardContent className="flex flex-wrap items-center gap-2 py-3">
        <span className="text-sm font-medium">
          {t('packages.batchSummary.title')}
        </span>
        <Badge variant="secondary" className="gap-1">
          <CheckCircle className="h-3 w-3 text-green-500" />
          {t('packages.batchSummary.updated', { count: summary.updated })}
        </Badge>
        {pinnedTotal > 0 && (
          <Badge variant="outline" className="gap-1" data-testid="batch-summary-pinned">
            <Pin className="h-3 w-3" />
            {t('packages.batchSummary.pinned', {
              count: pinnedTotal,
              soft: summary.pinnedSoft,
              blocked: summary.pinnedBlocked,
              gated: summary.pinnedGated,
            })}
          </Badge>
        )}
        {summary.ignored > 0 && (
          <Badge variant="outline" className="gap-1" data-testid="batch-summary-ignored">
            <EyeOff className="h-3 w-3" />
            {t('packages.batchSummary.ignored', { count: summary.ignored })}
          </Badge>
        )}
        {summary.alreadyLatest > 0 && (
          <Badge variant="outline" className="gap-1">
            {t('packages.batchSummary.alreadyLatest', {
              count: summary.alreadyLatest,
            })}
          </Badge>
        )}
        {summary.failed > 0 && (
          <Badge variant="destructive" className="gap-1" data-testid="batch-summary-failed">
            <XCircle className="h-3 w-3" />
            {t('packages.batchSummary.failed', { count: summary.failed })}
          </Badge>
        )}
        {summary.unknown > 0 && (
          <Badge variant="outline" className="gap-1">
            {t('packages.batchSummary.skippedOther', { count: summary.unknown })}
          </Badge>
        )}
        {onDismiss && (
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto h-6 w-6"
            onClick={onDismiss}
            aria-label={t('packages.batchSummary.dismiss')}
            data-testid="batch-summary-dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
