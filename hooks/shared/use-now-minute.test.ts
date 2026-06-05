import { act, renderHook } from '@testing-library/react';
import { useNowMinute } from './use-now-minute';

describe('useNowMinute', () => {
  it('returns the current time rounded down to the minute', () => {
    const { result } = renderHook(() => useNowMinute());
    const value = result.current;
    expect(value % 60_000).toBe(0);
    expect(Math.abs(Date.now() - value)).toBeLessThan(60_000);
  });

  it('is stable across re-renders within the same minute', () => {
    const { result, rerender } = renderHook(() => useNowMinute());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it('advances when the shared interval crosses a minute boundary', () => {
    jest.useFakeTimers();
    try {
      const { result } = renderHook(() => useNowMinute());
      const first = result.current;
      act(() => {
        jest.advanceTimersByTime(2 * 60_000);
      });
      expect(result.current).toBeGreaterThan(first);
      expect(result.current % 60_000).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
