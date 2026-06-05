import { act, renderHook, waitFor } from '@testing-library/react';
import { useWslPathConverter } from './use-wsl-path-converter';
import { useWslStore } from '@/lib/stores/wsl';
import { DEFAULT_WSL_OVERVIEW_CONTEXT } from '@/lib/wsl/workflow';

function resetStore() {
  useWslStore.setState({
    savedCommands: [],
    distroTags: {},
    availableTags: ['dev', 'test', 'prod', 'experiment'],
    customProfiles: [],
    backupSchedules: [],
    workflowPresets: [],
    workflowSummaries: [],
    overviewContext: DEFAULT_WSL_OVERVIEW_CONTEXT,
    pathConvertHistory: [],
  });
}

describe('useWslPathConverter', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetStore();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('starts idle with empty output', () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/foo');
    const { result } = renderHook(() => useWslPathConverter({ convertPath }));
    expect(result.current.input).toBe('');
    expect(result.current.output).toBe('');
    expect(result.current.status).toBe('idle');
    expect(result.current.direction).toBe('win-to-wsl');
  });

  it('debounces input and triggers conversion after delay', async () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/foo');
    const { result } = renderHook(() => useWslPathConverter({ convertPath, debounceMs: 300 }));

    act(() => {
      result.current.setInput('C:\\foo');
    });
    expect(convertPath).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(299);
    });
    expect(convertPath).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    await waitFor(() => expect(convertPath).toHaveBeenCalledTimes(1));
    expect(convertPath).toHaveBeenCalledWith('C:\\foo', undefined, false);
    await waitFor(() => expect(result.current.output).toBe('/mnt/c/foo'));
    expect(result.current.status).toBe('success');
  });

  it('passes toWindows=true when direction is wsl-to-win', async () => {
    const convertPath = jest.fn().mockResolvedValue('C:\\foo');
    const { result } = renderHook(() => useWslPathConverter({ convertPath, debounceMs: 0 }));

    act(() => {
      result.current.setDirection('wsl-to-win');
      result.current.setInput('/mnt/c/foo');
    });
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    await waitFor(() => expect(convertPath).toHaveBeenCalledTimes(1));
    expect(convertPath).toHaveBeenCalledWith('/mnt/c/foo', undefined, true);
  });

  it('records history on success and dedupes when re-converting the same path+direction', async () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/a');
    const { result } = renderHook(() => useWslPathConverter({ convertPath, debounceMs: 0 }));

    act(() => {
      result.current.setInput('C:\\a');
    });
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    await waitFor(() => expect(result.current.history).toHaveLength(1));

    // Type something else then back to the same input — should trigger a second conversion call
    // but the history must still contain only one entry for that input+direction pair.
    act(() => result.current.setInput('C:\\b'));
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    act(() => result.current.setInput('C:\\a'));
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    await waitFor(() => expect(convertPath).toHaveBeenCalledTimes(3));
    expect(result.current.history.filter((entry) => entry.input === 'C:\\a')).toHaveLength(1);
    expect(result.current.history[0]?.input).toBe('C:\\a');
  });

  it('reports error state when convertPath rejects', async () => {
    const convertPath = jest.fn().mockRejectedValue(new Error('bad path'));
    const { result } = renderHook(() => useWslPathConverter({ convertPath, debounceMs: 0 }));

    act(() => {
      result.current.setInput('C:\\bad');
    });
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toContain('bad path');
    expect(result.current.history).toEqual([]);
  });

  it('clears output when input is emptied', async () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/x');
    const { result } = renderHook(() => useWslPathConverter({ convertPath, debounceMs: 0 }));

    act(() => {
      result.current.setInput('C:\\x');
    });
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    await waitFor(() => expect(result.current.output).toBe('/mnt/c/x'));

    act(() => {
      result.current.setInput('');
    });
    expect(result.current.output).toBe('');
    expect(result.current.status).toBe('idle');
  });

  it('applies history entry by populating input/output/direction', () => {
    const convertPath = jest.fn();
    const { result } = renderHook(() => useWslPathConverter({ convertPath }));

    act(() => {
      result.current.applyHistoryEntry({
        input: '/mnt/d/data',
        output: 'D:\\data',
        direction: 'wsl-to-win',
        at: '2026-05-21T00:00:00Z',
      });
    });

    expect(result.current.direction).toBe('wsl-to-win');
    expect(result.current.input).toBe('/mnt/d/data');
    expect(result.current.output).toBe('D:\\data');
    expect(result.current.status).toBe('success');
  });

  it('toggleDirection flips between win-to-wsl and wsl-to-win', () => {
    const convertPath = jest.fn();
    const { result } = renderHook(() => useWslPathConverter({ convertPath }));

    expect(result.current.direction).toBe('win-to-wsl');
    act(() => result.current.toggleDirection());
    expect(result.current.direction).toBe('wsl-to-win');
    act(() => result.current.toggleDirection());
    expect(result.current.direction).toBe('win-to-wsl');
  });

  it('clearHistory empties the persisted history', async () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/h');
    const { result } = renderHook(() => useWslPathConverter({ convertPath, debounceMs: 0 }));

    act(() => result.current.setInput('C:\\h'));
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    await waitFor(() => expect(result.current.history).toHaveLength(1));

    act(() => result.current.clearHistory());
    expect(result.current.history).toEqual([]);
  });

  it('convert() runs immediately bypassing debounce', async () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/imm');
    const { result } = renderHook(() => useWslPathConverter({ convertPath, debounceMs: 1000 }));

    act(() => result.current.setInput('C:\\imm'));
    let output: string | null = null;
    await act(async () => {
      output = await result.current.convert();
    });
    expect(output).toBe('/mnt/c/imm');
    expect(convertPath).toHaveBeenCalled();
  });
});
