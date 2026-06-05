import { formatRelativeUsedAt } from './relative-time';

describe('formatRelativeUsedAt', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-06-04T12:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns null for legacy zero timestamps', () => {
    expect(formatRelativeUsedAt(0, 'en')).toBeNull();
  });

  it('returns null for invalid timestamps', () => {
    expect(formatRelativeUsedAt(Number.NaN, 'en')).toBeNull();
    expect(formatRelativeUsedAt(-5, 'en')).toBeNull();
  });

  it('formats minutes ago in English', () => {
    const ts = Date.now() - 3 * 60 * 1000;
    expect(formatRelativeUsedAt(ts, 'en')).toBe('3 minutes ago');
  });

  it('formats hours ago in Chinese', () => {
    const ts = Date.now() - 2 * 60 * 60 * 1000;
    expect(formatRelativeUsedAt(ts, 'zh')).toBe('2小时前');
  });

  it('formats days ago', () => {
    const ts = Date.now() - 3 * 24 * 60 * 60 * 1000;
    expect(formatRelativeUsedAt(ts, 'en')).toBe('3 days ago');
  });

  it('uses natural wording for very recent usage', () => {
    const ts = Date.now() - 10 * 1000;
    // numeric: 'auto' yields e.g. "10 seconds ago"
    expect(formatRelativeUsedAt(ts, 'en')).toMatch(/second/);
  });
});
