/**
 * Locale-aware relative time for toolbox usage timestamps (milliseconds).
 * Uses Intl.RelativeTimeFormat so zh/en localization comes for free.
 */

const DIVISIONS: Array<{ amount: number; unit: Intl.RelativeTimeFormatUnit }> = [
  { amount: 60, unit: 'seconds' },
  { amount: 60, unit: 'minutes' },
  { amount: 24, unit: 'hours' },
  { amount: 7, unit: 'days' },
  { amount: 4.34524, unit: 'weeks' },
  { amount: 12, unit: 'months' },
  { amount: Number.POSITIVE_INFINITY, unit: 'years' },
];

/**
 * Format a past timestamp (ms) relative to now, e.g. "3 minutes ago" / "3 分钟前".
 * Returns null for non-positive timestamps (legacy entries migrated with ts: 0).
 */
export function formatRelativeUsedAt(ts: number, locale: string): string | null {
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const formatter = new Intl.RelativeTimeFormat(locale === 'zh' ? 'zh-CN' : 'en', {
    numeric: 'auto',
  });
  let duration = (ts - Date.now()) / 1000;
  for (const division of DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return formatter.format(Math.round(duration), division.unit);
    }
    duration /= division.amount;
  }
  return null;
}
