export interface ChangelogEntry {
  version: string;
  releasedAt: string;
  highlights: string[];
  improvements: string[];
  fixes: string[];
}

export const CURRENT_APP_VERSION = "1.9.0";

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: "1.9.0",
    releasedAt: "2026-04-22",
    highlights: [
      "Dashboard refactor with header KPI strip and configurable side-drawer editor.",
      "Seven new high-value widgets: Git quick access, live downloads, log alerts, package conflicts, system monitor, terminal launcher, and What's New.",
      "Compact / Comfortable / Spacious density actually changes card padding, font sizes, and icons.",
    ],
    improvements: [
      "Per-zone responsive grid rules for md / xl / 2xl breakpoints.",
      "Workspace Trends promoted to the top of the priority zone.",
      "Shared range indicator for analytics widgets.",
    ],
    fixes: [
      "Stats Overview no longer flashes a clickable surface while loading.",
      "Required widgets surface tooltips explaining why they cannot be removed.",
    ],
  },
];

export function getLatestChangelogEntry(): ChangelogEntry {
  return CHANGELOG_ENTRIES[0];
}

export function getChangelogForVersion(version: string): ChangelogEntry | undefined {
  return CHANGELOG_ENTRIES.find((entry) => entry.version === version);
}
