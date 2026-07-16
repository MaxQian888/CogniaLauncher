import { renderHook, act, waitFor } from '@testing-library/react';
import { useClipboardDetect } from './use-clipboard-detect';
import type { UnifiedTool } from '@/types/toolbox-runtime';

const readClipboard = jest.fn();
jest.mock('@/lib/clipboard', () => ({
  readClipboard: () => readClipboard(),
}));

const TOOLS = [
  {
    id: 'builtin:json-formatter',
    name: 'JSON Formatter',
    acceptedDataTypes: ['json'],
  },
] as unknown as UnifiedTool[];

describe('useClipboardDetect', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not read the clipboard while disabled', () => {
    renderHook(() => useClipboardDetect(false, TOOLS));
    expect(readClipboard).not.toHaveBeenCalled();
  });

  it('suggests matching tools for detected clipboard content when enabled', async () => {
    readClipboard.mockResolvedValue('{"a": 1, "b": [2, 3]}');

    const { result } = renderHook(() => useClipboardDetect(true, TOOLS));

    await waitFor(() => {
      expect(result.current.suggestion).not.toBeNull();
    });
    expect(result.current.suggestion?.suggestions[0]?.toolId).toBe('builtin:json-formatter');
  });

  it('never re-suggests identical content after dismissal', async () => {
    readClipboard.mockResolvedValue('{"a": 1}');

    const { result } = renderHook(() => useClipboardDetect(true, TOOLS));
    await waitFor(() => expect(result.current.suggestion).not.toBeNull());

    act(() => {
      result.current.dismiss();
    });
    expect(result.current.suggestion).toBeNull();

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });
    expect(result.current.suggestion).toBeNull();
  });

  it('stays quiet when clipboard reads fail', async () => {
    readClipboard.mockRejectedValue(new Error('denied'));

    const { result } = renderHook(() => useClipboardDetect(true, TOOLS));
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.suggestion).toBeNull();
  });

  it('ignores clipboard content that matches no tool', async () => {
    readClipboard.mockResolvedValue('just some plain words');

    const { result } = renderHook(() => useClipboardDetect(true, TOOLS));
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.suggestion).toBeNull();
  });
});
