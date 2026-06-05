import { renderHook } from '@testing-library/react';
import { useToolboxRecommendations } from './use-toolbox-recommendations';
import type { UnifiedTool } from '@/hooks/toolbox/use-toolbox';

const makeTool = (
  id: string,
  name: string,
  overrides: Partial<UnifiedTool> = {},
): UnifiedTool => ({
  id,
  name,
  description: `${name} tool description`,
  icon: 'Braces',
  category: 'formatters',
  keywords: [name.toLowerCase().split(' ')[0]],
  isBuiltIn: true,
  isNew: false,
  isBeta: false,
  ...overrides,
});

const TOOLS: UnifiedTool[] = [
  makeTool('builtin:json', 'JSON Formatter', { keywords: ['json', 'format'] }),
  makeTool('builtin:uuid', 'UUID Generator', { keywords: ['uuid', 'id'] }),
  makeTool('builtin:hash', 'Hash Generator', { keywords: ['hash', 'sha'], isNew: true }),
  makeTool('builtin:lorem', 'Lorem Generator', { keywords: ['lorem', 'text'] }),
];

describe('useToolboxRecommendations', () => {
  it('similar() ranks direct matches first', () => {
    const { result } = renderHook(() => useToolboxRecommendations(TOOLS, {}));
    const out = result.current.similar('json');
    expect(out[0]?.id).toBe('builtin:json');
  });

  it('similar() returns empty for an empty query', () => {
    const { result } = renderHook(() => useToolboxRecommendations(TOOLS, {}));
    expect(result.current.similar('  ')).toEqual([]);
  });

  it('similar() matches near-miss prefixes', () => {
    const { result } = renderHook(() => useToolboxRecommendations(TOOLS, {}));
    const out = result.current.similar('uuidd');
    expect(out.some((tool) => tool.id === 'builtin:uuid')).toBe(true);
  });

  it('similar() respects the limit', () => {
    const { result } = renderHook(() => useToolboxRecommendations(TOOLS, {}));
    expect(result.current.similar('generator', 2)).toHaveLength(2);
  });

  it('mostUsed() ranks by use count and skips unused tools', () => {
    const counts = { 'builtin:uuid': 9, 'builtin:json': 3 };
    const { result } = renderHook(() => useToolboxRecommendations(TOOLS, counts));
    const out = result.current.mostUsed();
    expect(out.map((tool) => tool.id)).toEqual(['builtin:uuid', 'builtin:json']);
  });

  it('newest() prefers tools flagged as new', () => {
    const { result } = renderHook(() => useToolboxRecommendations(TOOLS, {}));
    const out = result.current.newest();
    expect(out[0]?.id).toBe('builtin:hash');
  });

  it('newest() falls back to the full pool when nothing is new', () => {
    const noNew = TOOLS.map((tool) => ({ ...tool, isNew: false }));
    const { result } = renderHook(() => useToolboxRecommendations(noNew, {}));
    expect(result.current.newest(2)).toHaveLength(2);
  });
});
