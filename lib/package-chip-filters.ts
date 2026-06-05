import type { InstalledPackage, PackageSummary, UpdateInfo } from '@/lib/tauri';
import {
  getPackageKey,
  isPackageBookmarked,
  isPackagePinned,
} from '@/lib/packages';
import type { PackagesActiveChips } from '@/lib/stores/packages';

const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export interface ApplyChipFiltersOptions {
  activeChips: PackagesActiveChips;
  pinnedPackages: string[];
  bookmarkedPackages: string[];
  installedPackages: InstalledPackage[];
  updates: UpdateInfo[];
  source: 'installed' | 'search';
}

function makeInstalledLookup(installedPackages: InstalledPackage[]): Set<string> {
  return new Set(installedPackages.map(getPackageKey));
}

function makeUpdatesLookup(updates: UpdateInfo[]): Set<string> {
  return new Set(updates.map((u) => `${u.provider}:${u.name}`));
}

export function applyChipFilters<T extends InstalledPackage | PackageSummary>(
  packages: readonly T[],
  options: ApplyChipFiltersOptions,
): T[] {
  const {
    activeChips,
    pinnedPackages,
    bookmarkedPackages,
    installedPackages,
    updates,
    source,
  } = options;

  const installedSet = makeInstalledLookup(installedPackages);
  const updatesSet = makeUpdatesLookup(updates);
  const now = Date.now();

  return packages.filter((pkg) => {
    const key = getPackageKey(pkg);

    if (activeChips.status.length > 0) {
      const isInstalled = source === 'installed' || installedSet.has(key);
      const matches = activeChips.status.some((status) => {
        switch (status) {
          case 'installed':
            return isInstalled;
          case 'not-installed':
            return !isInstalled;
          case 'has-updates':
            return updatesSet.has(key);
          case 'deprecated':
          case 'yanked':
            // Surface-level: row data does not carry deprecated/yanked flags.
            // Detail Sheet versions tab provides the canonical view.
            return false;
          default:
            return false;
        }
      });
      if (!matches) return false;
    }

    if (activeChips.providers.length > 0) {
      if (!activeChips.providers.includes(pkg.provider)) return false;
    }

    if (activeChips.collections.length > 0) {
      const matches = activeChips.collections.some((chip) => {
        switch (chip) {
          case 'pinned':
            return isPackagePinned(pinnedPackages, pkg.name, pkg.provider);
          case 'bookmarked':
            return isPackageBookmarked(bookmarkedPackages, pkg.name, pkg.provider);
          case 'recently-installed': {
            const installedAt = 'installed_at' in pkg ? pkg.installed_at : null;
            if (!installedAt) return false;
            const ts = Date.parse(installedAt);
            return Number.isFinite(ts) && now - ts < RECENT_WINDOW_MS;
          }
          default:
            return false;
        }
      });
      if (!matches) return false;
    }

    // License chips are tracked but list rows do not carry license metadata yet.
    // Toggling these is a no-op at the row level until the backend hydrates license
    // on `PackageSummary` / `InstalledPackage`.

    return true;
  });
}
