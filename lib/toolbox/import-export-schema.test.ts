import {
  applyToolboxPayload,
  buildToolboxPayload,
  summarizeToolboxPayload,
  validateToolboxPayload,
  TOOLBOX_CONFIG_PAYLOAD_VERSION,
  type ToolboxConfigPayload,
} from './import-export-schema';
import { useToolboxStore } from '@/lib/stores/toolbox';

const ALL_SECTIONS = {
  favorites: true,
  recentTools: true,
  toolPreferences: true,
  viewMode: true,
};

const NO_SECTIONS = {
  favorites: false,
  recentTools: false,
  toolPreferences: false,
  viewMode: false,
};

function resetStore() {
  useToolboxStore.setState({
    favorites: [],
    recentTools: [],
    toolUseCounts: {},
    toolPreferences: {},
    viewMode: 'grid',
  });
}

describe('validateToolboxPayload', () => {
  it('rejects non-object payloads', () => {
    expect(validateToolboxPayload(null).ok).toBe(false);
    expect(validateToolboxPayload('string').ok).toBe(false);
    expect(validateToolboxPayload([1, 2]).ok).toBe(false);
  });

  it('rejects wrong version', () => {
    const result = validateToolboxPayload({ version: 99, exportedAt: '2026-06-04T00:00:00Z' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('version'))).toBe(true);
    }
  });

  it('rejects a legacy v1 payload (assistancePanels dropped in v2)', () => {
    const result = validateToolboxPayload({
      version: 1,
      exportedAt: '2026-06-04T00:00:00.000Z',
      favorites: ['a'],
    });
    expect(result.ok).toBe(false);
  });

  it('rejects invalid exportedAt', () => {
    const result = validateToolboxPayload({
      version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
      exportedAt: 'not-a-date',
    });
    expect(result.ok).toBe(false);
  });

  it('accepts a minimal valid payload', () => {
    const result = validateToolboxPayload({
      version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
      exportedAt: '2026-06-04T00:00:00.000Z',
    });
    expect(result.ok).toBe(true);
  });

  it('sanitizes section contents on accept', () => {
    const result = validateToolboxPayload({
      version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
      exportedAt: '2026-06-04T00:00:00.000Z',
      favorites: ['a', 5, 'b'],
      recentTools: [{ id: 'x', ts: 100 }, 'legacy', { bad: true }],
      toolPreferences: { tool: { len: 3, nested: { drop: 1 } } },
      viewMode: 'list',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.favorites).toEqual(['a', 'b']);
      expect(result.data.recentTools).toEqual([
        { id: 'x', ts: 100 },
        { id: 'legacy', ts: 0 },
      ]);
      expect(result.data.toolPreferences).toEqual({ tool: { len: 3 } });
      expect(result.data.viewMode).toBe('list');
    }
  });

  it('reports type errors for malformed sections', () => {
    const result = validateToolboxPayload({
      version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
      exportedAt: '2026-06-04T00:00:00.000Z',
      favorites: 'not-an-array',
      viewMode: 'diagonal',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toHaveLength(2);
    }
  });
});

describe('summarizeToolboxPayload', () => {
  it('reports presence and counts per section', () => {
    const payload: ToolboxConfigPayload = {
      version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
      exportedAt: '2026-06-04T00:00:00.000Z',
      favorites: ['a', 'b'],
      viewMode: 'grid',
    };
    const summary = summarizeToolboxPayload(payload);
    const favorites = summary.find((s) => s.key === 'favorites');
    const recent = summary.find((s) => s.key === 'recentTools');
    expect(favorites).toEqual({ key: 'favorites', present: true, itemCount: 2 });
    expect(recent).toEqual({ key: 'recentTools', present: false, itemCount: null });
  });
});

describe('applyToolboxPayload / buildToolboxPayload round-trip', () => {
  beforeEach(resetStore);

  it('applies only the selected sections', () => {
    const payload: ToolboxConfigPayload = {
      version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
      exportedAt: '2026-06-04T00:00:00.000Z',
      favorites: ['builtin:a'],
      viewMode: 'list',
    };
    const applied = applyToolboxPayload(payload, {
      ...NO_SECTIONS,
      favorites: true,
    });
    expect(applied).toBe(1);
    expect(useToolboxStore.getState().favorites).toEqual(['builtin:a']);
    expect(useToolboxStore.getState().viewMode).toBe('grid'); // viewMode not selected
  });

  it('skips sections missing from the payload even when selected', () => {
    const payload: ToolboxConfigPayload = {
      version: TOOLBOX_CONFIG_PAYLOAD_VERSION,
      exportedAt: '2026-06-04T00:00:00.000Z',
    };
    expect(applyToolboxPayload(payload, ALL_SECTIONS)).toBe(0);
  });

  it('round-trips store state through build → validate → apply', () => {
    useToolboxStore.setState({
      favorites: ['builtin:x'],
      recentTools: [{ id: 'builtin:x', ts: 123 }],
      toolPreferences: { 'builtin:x': { size: 9 } },
      viewMode: 'list',
    });

    const exported = buildToolboxPayload(ALL_SECTIONS, '2026-06-04T00:00:00.000Z');
    const validated = validateToolboxPayload(JSON.parse(JSON.stringify(exported)));
    expect(validated.ok).toBe(true);

    resetStore();
    if (validated.ok) {
      const applied = applyToolboxPayload(validated.data, ALL_SECTIONS);
      expect(applied).toBe(4);
    }
    const state = useToolboxStore.getState();
    expect(state.favorites).toEqual(['builtin:x']);
    expect(state.recentTools).toEqual([{ id: 'builtin:x', ts: 123 }]);
    expect(state.toolPreferences).toEqual({ 'builtin:x': { size: 9 } });
    expect(state.viewMode).toBe('list');
  });

  it('build respects section selection', () => {
    useToolboxStore.setState({ favorites: ['a'], viewMode: 'list' });
    const payload = buildToolboxPayload(
      { ...NO_SECTIONS, favorites: true },
      '2026-06-04T00:00:00.000Z',
    );
    expect(payload.favorites).toEqual(['a']);
    expect(payload.viewMode).toBeUndefined();
    expect(payload.recentTools).toBeUndefined();
  });
});
