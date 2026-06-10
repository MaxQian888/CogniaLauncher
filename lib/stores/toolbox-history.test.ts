import { act, renderHook } from '@testing-library/react';
import {
  sanitizeHistoryEntries,
  sanitizeHistoryMap,
  useToolHistoryStore,
} from '@/lib/stores/toolbox-history';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';

describe('useToolHistoryStore', () => {
  beforeEach(() => {
    useToolHistoryStore.setState({ byTool: {} });
  });

  it('pushes entries newest-first per tool', () => {
    const { result } = renderHook(() => useToolHistoryStore());
    act(() => {
      result.current.pushEntry('builtin:json-formatter', { output: 'a', summary: 'first' });
      result.current.pushEntry('builtin:json-formatter', { output: 'b', summary: 'second' });
    });
    const entries = result.current.byTool['builtin:json-formatter'];
    expect(entries).toHaveLength(2);
    expect(entries[0].summary).toBe('second');
    expect(entries[1].summary).toBe('first');
    expect(entries[0].output).toBe('b');
  });

  it('keeps per-tool histories isolated', () => {
    const { result } = renderHook(() => useToolHistoryStore());
    act(() => {
      result.current.pushEntry('builtin:a', { output: 'x', summary: 's' });
      result.current.pushEntry('builtin:b', { output: 'y', summary: 's' });
    });
    expect(result.current.byTool['builtin:a']).toHaveLength(1);
    expect(result.current.byTool['builtin:b']).toHaveLength(1);
  });

  it('caps a tool history at historyPerTool', () => {
    const { result } = renderHook(() => useToolHistoryStore());
    act(() => {
      for (let i = 0; i < TOOLBOX_LIMITS.historyPerTool + 10; i++) {
        result.current.pushEntry('builtin:a', { output: `out-${i}`, summary: `s-${i}` });
      }
    });
    const entries = result.current.byTool['builtin:a'];
    expect(entries).toHaveLength(TOOLBOX_LIMITS.historyPerTool);
    // newest first → last pushed survives, oldest evicted
    expect(entries[0].summary).toBe(`s-${TOOLBOX_LIMITS.historyPerTool + 9}`);
  });

  it('truncates oversized output/input and flags truncated', () => {
    const { result } = renderHook(() => useToolHistoryStore());
    const big = 'z'.repeat(TOOLBOX_LIMITS.historyEntryChars + 500);
    act(() => {
      result.current.pushEntry('builtin:a', { input: big, output: big, summary: 's' });
    });
    const entry = result.current.byTool['builtin:a'][0];
    expect(entry.output.length).toBe(TOOLBOX_LIMITS.historyEntryChars);
    expect(entry.input?.length).toBe(TOOLBOX_LIMITS.historyEntryChars);
    expect(entry.truncated).toBe(true);
  });

  it('clears a single tool history and all histories', () => {
    const { result } = renderHook(() => useToolHistoryStore());
    act(() => {
      result.current.pushEntry('builtin:a', { output: 'x', summary: 's' });
      result.current.pushEntry('builtin:b', { output: 'y', summary: 's' });
    });
    act(() => {
      result.current.clearTool('builtin:a');
    });
    expect(result.current.byTool['builtin:a']).toBeUndefined();
    expect(result.current.byTool['builtin:b']).toHaveLength(1);
    act(() => {
      result.current.clearAll();
    });
    expect(result.current.byTool).toEqual({});
  });

  it('sanitizes malformed persisted entries and caps length', () => {
    const entries = sanitizeHistoryEntries([
      { id: 'ok', toolId: 'builtin:a', ts: 5, output: 'o', summary: 's', input: 'i', truncated: true },
      { id: 'no-output', toolId: 'builtin:a', ts: 5, summary: 's' },
      'garbage',
      { id: 'bad-ts', toolId: 'builtin:a', ts: -1, output: 'o', summary: 's' },
    ]);
    expect(entries.map((e) => e.id)).toEqual(['ok', 'bad-ts']);
    expect(entries[1].ts).toBe(0);
    expect(entries[0].truncated).toBe(true);
  });

  it('sanitizeHistoryMap drops empty/invalid tool buckets', () => {
    const map = sanitizeHistoryMap({
      'builtin:a': [{ id: '1', toolId: 'builtin:a', ts: 1, output: 'o', summary: 's' }],
      'builtin:b': ['junk'],
      'builtin:c': 'not-an-array',
    });
    expect(Object.keys(map)).toEqual(['builtin:a']);
  });
});
