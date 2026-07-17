import { renderHook } from '@testing-library/react';
import { useCompactOverlayMode } from './use-compact-overlay-mode';

describe('useCompactOverlayMode', () => {
  afterEach(() => {
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('is false in a normal window', () => {
    const { result } = renderHook(() => useCompactOverlayMode());
    expect(result.current).toBe(false);
  });

  it('is true when the compact query param is present', () => {
    window.history.replaceState(null, '', '/toolbox/json-formatter?compact=1');
    const { result } = renderHook(() => useCompactOverlayMode());
    expect(result.current).toBe(true);
  });

  it('persists compact mode for the session after the param is dropped', () => {
    window.history.replaceState(null, '', '/toolbox/json-formatter?compact=1');
    const first = renderHook(() => useCompactOverlayMode());
    expect(first.result.current).toBe(true);
    first.unmount();

    // In-overlay navigation loses the query param but keeps the session flag.
    window.history.replaceState(null, '', '/toolbox/base64-converter');
    const second = renderHook(() => useCompactOverlayMode());
    expect(second.result.current).toBe(true);
  });
});
