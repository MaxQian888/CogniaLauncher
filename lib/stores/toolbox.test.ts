import { act, renderHook } from '@testing-library/react';
import { useToolboxStore } from '@/lib/stores/toolbox';

describe('useToolboxStore', () => {
  beforeEach(() => {
    // Reset store to clean defaults
    useToolboxStore.setState({
      favorites: [],
      recentTools: [],
      toolUseCounts: {},
      toolPreferences: {},
      viewMode: 'grid',
      toolLifecycles: {},
      continuationHint: null,
      pendingToolInput: null,
      selectedCategory: 'all',
      chipFilter: 'all',
      searchQuery: '',
      activeToolId: null,
      hoveredToolId: null,
      isSelecting: false,
      selectedToolIds: [],
    });
  });

  // --- Initial state ---

  it('should have correct default state', () => {
    const { result } = renderHook(() => useToolboxStore());
    expect(result.current.selectedCategory).toBe('all');
    expect(result.current.chipFilter).toBe('all');
    expect(result.current.searchQuery).toBe('');
    expect(result.current.activeToolId).toBeNull();
    expect(result.current.hoveredToolId).toBeNull();
    expect(result.current.isSelecting).toBe(false);
    expect(result.current.selectedToolIds).toEqual([]);
    expect(result.current.viewMode).toBe('grid');
  });

  // --- Favorites ---

  it('should toggle a tool as favorite', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.toggleFavorite('builtin:json-formatter');
    });
    expect(result.current.favorites).toContain('builtin:json-formatter');
  });

  it('should remove a favorite on second toggle', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.toggleFavorite('builtin:json-formatter');
    });
    act(() => {
      result.current.toggleFavorite('builtin:json-formatter');
    });
    expect(result.current.favorites).not.toContain('builtin:json-formatter');
  });

  it('should support multiple favorites', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.toggleFavorite('builtin:json-formatter');
      result.current.toggleFavorite('builtin:uuid-generator');
    });
    expect(result.current.favorites).toHaveLength(2);
  });

  it('clears all favorites with clearFavorites', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.toggleFavorite('a');
      result.current.toggleFavorite('b');
    });
    expect(result.current.favorites).toHaveLength(2);
    act(() => {
      result.current.clearFavorites();
    });
    expect(result.current.favorites).toEqual([]);
  });

  it('reorderFavorites moves the active id to the over position', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.toggleFavorite('a');
      result.current.toggleFavorite('b');
      result.current.toggleFavorite('c');
    });
    act(() => {
      result.current.reorderFavorites('c', 'a');
    });
    expect(result.current.favorites).toEqual(['c', 'a', 'b']);
  });

  it('reorderFavorites ignores unknown ids', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.toggleFavorite('a');
      result.current.toggleFavorite('b');
    });
    act(() => {
      result.current.reorderFavorites('missing', 'a');
    });
    expect(result.current.favorites).toEqual(['a', 'b']);
  });

  it('bulkSetFavorites adds and removes ids in batch', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.toggleFavorite('a');
    });
    act(() => {
      result.current.bulkSetFavorites(['a', 'b', 'c'], true);
    });
    expect(result.current.favorites).toEqual(expect.arrayContaining(['a', 'b', 'c']));
    expect(result.current.favorites).toHaveLength(3);

    act(() => {
      result.current.bulkSetFavorites(['a', 'c'], false);
    });
    expect(result.current.favorites).toEqual(['b']);
  });

  // --- Recent tools ---

  it('should add a tool to recent list (with timestamp)', () => {
    const { result } = renderHook(() => useToolboxStore());
    const before = Date.now();
    act(() => {
      result.current.addRecent('builtin:json-formatter');
    });
    expect(result.current.recentTools[0]?.id).toBe('builtin:json-formatter');
    expect(result.current.recentTools[0]?.ts).toBeGreaterThanOrEqual(before);
  });

  it('should move duplicates to front of recent list', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.addRecent('tool-a');
      result.current.addRecent('tool-b');
      result.current.addRecent('tool-a');
    });
    expect(result.current.recentTools[0]?.id).toBe('tool-a');
    expect(result.current.recentTools[1]?.id).toBe('tool-b');
    expect(result.current.recentTools).toHaveLength(2);
  });

  it('should limit recent tools to 10', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      for (let i = 0; i < 15; i++) {
        result.current.addRecent(`tool-${i}`);
      }
    });
    expect(result.current.recentTools).toHaveLength(10);
    expect(result.current.recentTools[0]?.id).toBe('tool-14');
  });

  it('clears all recent tools with clearRecentTools', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.addRecent('a');
      result.current.addRecent('b');
    });
    expect(result.current.recentTools).toHaveLength(2);
    act(() => {
      result.current.clearRecentTools();
    });
    expect(result.current.recentTools).toEqual([]);
  });

  // --- Tool usage counts ---

  it('should increment toolUseCounts on addRecent', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.addRecent('tool-a');
      result.current.addRecent('tool-b');
      result.current.addRecent('tool-a');
    });
    expect(result.current.toolUseCounts['tool-a']).toBe(2);
    expect(result.current.toolUseCounts['tool-b']).toBe(1);
  });

  it('should start toolUseCounts at 0 for new tools', () => {
    const { result } = renderHook(() => useToolboxStore());
    expect(result.current.toolUseCounts).toEqual({});
    act(() => {
      result.current.addRecent('new-tool');
    });
    expect(result.current.toolUseCounts['new-tool']).toBe(1);
  });

  // --- View mode ---

  it('should toggle view mode to list', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.setViewMode('list');
    });
    expect(result.current.viewMode).toBe('list');
  });

  it('should toggle view mode back to grid', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.setViewMode('list');
    });
    act(() => {
      result.current.setViewMode('grid');
    });
    expect(result.current.viewMode).toBe('grid');
  });

  // --- Category ---

  it('should set selected category', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.setCategory('formatters');
    });
    expect(result.current.selectedCategory).toBe('formatters');
  });

  it('should support special categories', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.setCategory('favorites');
    });
    expect(result.current.selectedCategory).toBe('favorites');
    act(() => {
      result.current.setCategory('recent');
    });
    expect(result.current.selectedCategory).toBe('recent');
  });

  // --- Chip filter ---

  it('cycles chip filter values', () => {
    const { result } = renderHook(() => useToolboxStore());
    expect(result.current.chipFilter).toBe('all');
    act(() => {
      result.current.setChipFilter('new');
    });
    expect(result.current.chipFilter).toBe('new');
    act(() => {
      result.current.setChipFilter('plugin');
    });
    expect(result.current.chipFilter).toBe('plugin');
  });

  // --- Search ---

  it('should set search query', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.setSearchQuery('json');
    });
    expect(result.current.searchQuery).toBe('json');
  });

  // --- Active / hovered tool ---

  it('should set active tool ID', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.setActiveToolId('builtin:json-formatter');
    });
    expect(result.current.activeToolId).toBe('builtin:json-formatter');
  });

  it('should clear active tool ID', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.setActiveToolId('some-tool');
    });
    act(() => {
      result.current.setActiveToolId(null);
    });
    expect(result.current.activeToolId).toBeNull();
  });

  it('tracks hovered tool id for preview hover panel', () => {
    const { result } = renderHook(() => useToolboxStore());
    act(() => {
      result.current.setHoveredToolId('builtin:uuid-generator');
    });
    expect(result.current.hoveredToolId).toBe('builtin:uuid-generator');
    act(() => {
      result.current.setHoveredToolId(null);
    });
    expect(result.current.hoveredToolId).toBeNull();
  });

  // --- Selection actions ---

  describe('selection mode', () => {
    it('enterSelection clears prior selected ids and sets flag', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.toggleSelected('a');
        result.current.enterSelection();
      });
      expect(result.current.isSelecting).toBe(true);
      expect(result.current.selectedToolIds).toEqual([]);
    });

    it('toggleSelected adds and removes ids', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.toggleSelected('a');
      });
      expect(result.current.selectedToolIds).toEqual(['a']);
      act(() => {
        result.current.toggleSelected('b');
      });
      expect(result.current.selectedToolIds).toEqual(['a', 'b']);
      act(() => {
        result.current.toggleSelected('a');
      });
      expect(result.current.selectedToolIds).toEqual(['b']);
    });

    it('selectAll replaces ids and dedupes', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.selectAll(['a', 'b', 'a', 'c']);
      });
      expect(result.current.selectedToolIds).toEqual(['a', 'b', 'c']);
    });

    it('clearSelection empties the list without exiting selection mode', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.enterSelection();
        result.current.selectAll(['a', 'b']);
      });
      act(() => {
        result.current.clearSelection();
      });
      expect(result.current.isSelecting).toBe(true);
      expect(result.current.selectedToolIds).toEqual([]);
    });

    it('exitSelection resets both flag and ids', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.enterSelection();
        result.current.selectAll(['a']);
        result.current.exitSelection();
      });
      expect(result.current.isSelecting).toBe(false);
      expect(result.current.selectedToolIds).toEqual([]);
    });
  });

  describe('tool preferences', () => {
    it('should merge tool preferences by toolId', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.setToolPreferences('json-formatter', { indent: '4', sortKeys: true });
      });
      act(() => {
        result.current.setToolPreferences('json-formatter', { escapeUnicode: true });
      });

      const preferences = result.current.getToolPreferences('json-formatter', {
        indent: '2',
        sortKeys: false,
        escapeUnicode: false,
      });

      expect(preferences.indent).toBe('4');
      expect(preferences.sortKeys).toBe(true);
      expect(preferences.escapeUnicode).toBe(true);
    });

    it('should fallback to defaults for mismatched types', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.setToolPreferences('json-formatter', { indent: 4 as unknown as string });
      });

      const preferences = result.current.getToolPreferences('json-formatter', {
        indent: '2',
        sortKeys: false,
      });

      expect(preferences.indent).toBe('2');
      expect(preferences.sortKeys).toBe(false);
    });
  });

  describe('tool lifecycle', () => {
    it('sets tool lifecycle phase', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.setToolLifecycle('plugin:test:tool', 'execute');
      });
      expect(result.current.toolLifecycles['plugin:test:tool']?.phase).toBe('execute');
    });

    it('clears tool lifecycle phase', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.setToolLifecycle('plugin:test:tool', 'failure', 'boom');
      });
      act(() => {
        result.current.clearToolLifecycle('plugin:test:tool');
      });
      expect(result.current.toolLifecycles['plugin:test:tool']).toBeUndefined();
    });
  });

  describe('continuation hint', () => {
    it('stores latest marketplace continuation hint', () => {
      const { result } = renderHook(() => useToolboxStore());

      act(() => {
        result.current.setContinuationHint({
          kind: 'marketplace-install',
          listingId: 'hello-world-rust',
          pluginId: 'com.cognia.hello-world',
          toolId: 'plugin:com.cognia.hello-world:hello',
          timestamp: 1234,
        });
      });

      expect(result.current.continuationHint).toEqual({
        kind: 'marketplace-install',
        listingId: 'hello-world-rust',
        pluginId: 'com.cognia.hello-world',
        toolId: 'plugin:com.cognia.hello-world:hello',
        timestamp: 1234,
      });
    });

    it('clears continuation hint', () => {
      const { result } = renderHook(() => useToolboxStore());

      act(() => {
        result.current.setContinuationHint({
          kind: 'marketplace-update',
          listingId: 'hello-world-rust',
          pluginId: 'com.cognia.hello-world',
          toolId: null,
          timestamp: 5678,
        });
      });

      act(() => {
        result.current.clearContinuationHint();
      });

      expect(result.current.continuationHint).toBeNull();
    });
  });

  describe('pending tool input', () => {
    const hint = {
      targetToolId: 'builtin:json-formatter',
      payload: '{"a":1}',
      dataType: 'json' as const,
      sourceToolId: 'builtin:base64-converter',
      ts: 42,
    };

    it('sets a pending tool input', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.setPendingToolInput(hint);
      });
      expect(result.current.pendingToolInput).toEqual(hint);
    });

    it('consumes and clears the input when the target matches', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.setPendingToolInput(hint);
      });
      let consumed: unknown;
      act(() => {
        consumed = result.current.consumePendingToolInput('builtin:json-formatter');
      });
      expect(consumed).toEqual(hint);
      expect(result.current.pendingToolInput).toBeNull();
    });

    it('returns null and keeps the input when the target does not match', () => {
      const { result } = renderHook(() => useToolboxStore());
      act(() => {
        result.current.setPendingToolInput(hint);
      });
      let consumed: unknown;
      act(() => {
        consumed = result.current.consumePendingToolInput('builtin:uuid-generator');
      });
      expect(consumed).toBeNull();
      expect(result.current.pendingToolInput).toEqual(hint);
    });
  });

  describe('persist migration', () => {
    const getPersistConfig = () =>
      (useToolboxStore as unknown as {
        persist: { getOptions: () => { migrate: (state: unknown, version: number) => unknown } };
      }).persist.getOptions();

    it('sanitizes malformed persisted state', () => {
      const migrated = getPersistConfig().migrate(
        {
          favorites: ['a', 123, 'b'],
          recentTools: ['x', 'y'],
          toolUseCounts: { ok: 2, bad: -1, weird: 'x' },
          toolPreferences: {
            'json-formatter': { indent: '2', sortKeys: true, invalid: { nested: true } },
            invalid: 'value',
          },
          viewMode: 'invalid',
        },
        5,
      ) as Record<string, unknown>;

      expect(migrated.favorites).toEqual(['a', 'b']);
      // v5 → v6: legacy string[] becomes RecentToolEntry[] with ts: 0
      expect(migrated.recentTools).toEqual([
        { id: 'x', ts: 0 },
        { id: 'y', ts: 0 },
      ]);
      expect(migrated.toolUseCounts).toEqual({ ok: 2 });
      expect(migrated.viewMode).toBe('grid');
      expect(migrated.toolPreferences).toEqual({
        'json-formatter': { indent: '2', sortKeys: true },
        invalid: {},
      });
    });

    it('preserves v6 RecentToolEntry shape and clamps invalid ts', () => {
      const migrated = getPersistConfig().migrate(
        {
          favorites: ['a'],
          recentTools: [
            { id: 'a', ts: 1700000000000 },
            { id: 'b', ts: -1 },
            { id: 'c' },
            { id: 'a', ts: 999 }, // duplicate id dropped
            'd', // legacy mixed entry still accepted
          ],
        },
        6,
      ) as Record<string, unknown>;

      expect(migrated.recentTools).toEqual([
        { id: 'a', ts: 1700000000000 },
        { id: 'b', ts: 0 },
        { id: 'c', ts: 0 },
        { id: 'd', ts: 0 },
      ]);
    });

    it('caps migrated recentTools to MAX_RECENT_TOOLS', () => {
      const big = Array.from({ length: 25 }, (_, i) => ({ id: `t${i}`, ts: i }));
      const migrated = getPersistConfig().migrate({ recentTools: big }, 6) as Record<string, unknown>;
      expect((migrated.recentTools as unknown[]).length).toBe(10);
    });
  });
});
