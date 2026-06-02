import {
  collectTags,
  matchesFilter,
  groupProfiles,
  reindexSortOrder,
} from './profile-organization';
import type { TerminalProfile } from '@/types/tauri';

function profile(overrides: Partial<TerminalProfile>): TerminalProfile {
  return {
    id: overrides.id ?? 'p',
    name: overrides.name ?? 'Profile',
    shellId: overrides.shellId ?? 'bash',
    args: [],
    envVars: {},
    cwd: null,
    startupCommand: null,
    envType: null,
    envVersion: null,
    isDefault: false,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

describe('profile-organization', () => {
  it('collectTags returns sorted distinct tags', () => {
    const tags = collectTags([
      profile({ id: 'a', tags: ['web', 'node'] }),
      profile({ id: 'b', tags: ['node', 'rust'] }),
    ]);
    expect(tags).toEqual(['node', 'rust', 'web']);
  });

  it('matchesFilter matches name/tag/shell and respects tag filter', () => {
    const p = profile({ name: 'Dev Shell', shellId: 'pwsh', tags: ['win'] });
    expect(matchesFilter(p, { query: 'dev' })).toBe(true);
    expect(matchesFilter(p, { query: 'pwsh' })).toBe(true);
    expect(matchesFilter(p, { query: 'win' })).toBe(true);
    expect(matchesFilter(p, { query: 'nope' })).toBe(false);
    expect(matchesFilter(p, { tag: 'win' })).toBe(true);
    expect(matchesFilter(p, { tag: 'mac' })).toBe(false);
  });

  it('groups with precedence favorites > recent > named > ungrouped', () => {
    const profiles = [
      profile({ id: 'fav', favorite: true }),
      profile({ id: 'rec' }),
      profile({ id: 'grp', group: 'Work' }),
      profile({ id: 'plain' }),
    ];
    const groups = groupProfiles(profiles, ['rec']);
    expect(groups.map((g) => g.kind)).toEqual([
      'favorites',
      'recent',
      'named',
      'ungrouped',
    ]);
    expect(groups[0].profileIds).toEqual(['fav']);
    expect(groups[1].profileIds).toEqual(['rec']);
    expect(groups[2].label).toBe('Work');
    expect(groups[3].profileIds).toEqual(['plain']);
  });

  it('a favorite that was recently launched stays in favorites only', () => {
    const profiles = [profile({ id: 'x', favorite: true })];
    const groups = groupProfiles(profiles, ['x']);
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe('favorites');
  });

  it('orders within a group by sortOrder then name', () => {
    const profiles = [
      profile({ id: 'b', name: 'Beta', sortOrder: 1 }),
      profile({ id: 'a', name: 'Alpha', sortOrder: 0 }),
      profile({ id: 'c', name: 'Gamma' }),
    ];
    const groups = groupProfiles(profiles, []);
    expect(groups[0].profileIds).toEqual(['a', 'b', 'c']);
  });

  it('reindexSortOrder only returns changed profiles', () => {
    const profiles = [
      profile({ id: 'a', sortOrder: 0 }),
      profile({ id: 'b', sortOrder: 1 }),
    ];
    // Swap order.
    const changed = reindexSortOrder(profiles, ['b', 'a']);
    expect(changed.map((p) => [p.id, p.sortOrder])).toEqual([
      ['b', 0],
      ['a', 1],
    ]);
  });
});
