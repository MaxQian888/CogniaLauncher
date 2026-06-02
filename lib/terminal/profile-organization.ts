import type { TerminalProfile } from '@/types/tauri';
import type { ProfileGroupView } from '@/types/terminal';

export interface ProfileFilter {
  /** Free-text query matched against name, tags, group, and shell id. */
  query?: string;
  /** When set, only profiles carrying this tag are kept. */
  tag?: string | null;
}

/** All distinct tags across the given profiles, sorted. */
export function collectTags(profiles: TerminalProfile[]): string[] {
  const set = new Set<string>();
  for (const p of profiles) {
    for (const tag of p.tags ?? []) {
      const trimmed = tag.trim();
      if (trimmed) set.add(trimmed);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** Whether a profile matches the given filter. */
export function matchesFilter(profile: TerminalProfile, filter: ProfileFilter): boolean {
  if (filter.tag && !(profile.tags ?? []).includes(filter.tag)) {
    return false;
  }
  const query = filter.query?.trim().toLowerCase();
  if (!query) return true;
  const haystack = [
    profile.name,
    profile.shellId,
    profile.group ?? '',
    ...(profile.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

/** Stable in-group ordering: explicit sortOrder ascending (nulls last), then name. */
function compareProfiles(a: TerminalProfile, b: TerminalProfile): number {
  const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
  const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
  if (ao !== bo) return ao - bo;
  return a.name.localeCompare(b.name);
}

/**
 * Group profiles into mutually-exclusive sections with precedence
 * favorites > recent > named group > ungrouped. Recent ordering follows
 * `recentIds`; all other groups use {@link compareProfiles}.
 */
export function groupProfiles(
  profiles: TerminalProfile[],
  recentIds: string[],
  filter: ProfileFilter = {},
): ProfileGroupView[] {
  const filtered = profiles.filter((p) => matchesFilter(p, filter));
  const byId = new Map(filtered.map((p) => [p.id, p]));
  const claimed = new Set<string>();

  const favorites = filtered
    .filter((p) => p.favorite)
    .sort(compareProfiles);
  favorites.forEach((p) => claimed.add(p.id));

  const recent = recentIds
    .map((id) => byId.get(id))
    .filter((p): p is TerminalProfile => !!p && !claimed.has(p.id));
  recent.forEach((p) => claimed.add(p.id));

  // Named groups (excluding already-claimed favorites/recent).
  const namedMap = new Map<string, TerminalProfile[]>();
  const ungrouped: TerminalProfile[] = [];
  for (const p of filtered) {
    if (claimed.has(p.id)) continue;
    const group = p.group?.trim();
    if (group) {
      const arr = namedMap.get(group) ?? [];
      arr.push(p);
      namedMap.set(group, arr);
    } else {
      ungrouped.push(p);
    }
  }

  const views: ProfileGroupView[] = [];
  if (favorites.length) {
    views.push({
      key: '__favorites__',
      label: 'favorites',
      kind: 'favorites',
      profileIds: favorites.map((p) => p.id),
    });
  }
  if (recent.length) {
    views.push({
      key: '__recent__',
      label: 'recent',
      kind: 'recent',
      profileIds: recent.map((p) => p.id),
    });
  }
  for (const name of [...namedMap.keys()].sort((a, b) => a.localeCompare(b))) {
    views.push({
      key: `group:${name}`,
      label: name,
      kind: 'named',
      profileIds: namedMap.get(name)!.sort(compareProfiles).map((p) => p.id),
    });
  }
  if (ungrouped.length) {
    views.push({
      key: '__ungrouped__',
      label: 'ungrouped',
      kind: 'ungrouped',
      profileIds: ungrouped.sort(compareProfiles).map((p) => p.id),
    });
  }
  return views;
}

/**
 * Reassign `sortOrder` for a flat list of profile ids in their new visual order.
 * Returns only the profiles whose sortOrder actually changed (to minimize writes).
 */
export function reindexSortOrder(
  profiles: TerminalProfile[],
  orderedIds: string[],
): TerminalProfile[] {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const changed: TerminalProfile[] = [];
  orderedIds.forEach((id, index) => {
    const profile = byId.get(id);
    if (profile && profile.sortOrder !== index) {
      changed.push({ ...profile, sortOrder: index });
    }
  });
  return changed;
}
