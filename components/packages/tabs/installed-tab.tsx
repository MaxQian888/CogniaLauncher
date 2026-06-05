'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { InstalledFilterBar, useInstalledFilter } from '@/components/packages/installed-filter-bar';
import { PackageList } from '@/components/packages/package-list';
import { VirtualizedDataTable } from '@/components/packages/list/virtualized-data-table';
import { usePackageStore } from '@/lib/stores/packages';
import { applyChipFilters } from '@/lib/package-chip-filters';
import type { InstalledPackage, PackageSummary, ProviderInfo } from '@/lib/tauri';

export interface InstalledTabProps {
  packages: InstalledPackage[];
  providers: ProviderInfo[];
  loading: boolean;
  pinnedPackages: string[];
  bookmarkedPackages: string[];
  resolvingDependencyKey: string | null;
  onUninstall: (name: string) => void;
  onSelect: (pkg: PackageSummary | InstalledPackage) => void;
  onResolveDependencies: (pkg: PackageSummary | InstalledPackage, source: 'installed' | 'search') => void;
  onPin: (name: string, version?: string, provider?: string) => void;
  onUnpin: (name: string, provider?: string) => void;
  onBookmark: (name: string, provider?: string) => void;
  /** Opens the per-package install options dialog (row context menu). */
  onOpenInstallOptions?: (name: string, provider?: string) => void;
}

export function InstalledTab({
  packages,
  providers,
  loading,
  pinnedPackages,
  bookmarkedPackages,
  resolvingDependencyKey,
  onUninstall,
  onSelect,
  onResolveDependencies,
  onPin,
  onUnpin,
  onBookmark,
  onOpenInstallOptions,
}: InstalledTabProps) {
  const { filter, setFilter, filteredPackages } = useInstalledFilter(packages);
  const viewMode = usePackageStore((s) => s.viewMode);
  const activeChips = usePackageStore((s) => s.activeChips);

  const chipFilteredPackages = applyChipFilters(filteredPackages, {
    activeChips,
    pinnedPackages,
    bookmarkedPackages,
    installedPackages: packages,
    updates: [],
    source: 'installed',
  });

  return (
    <>
      <InstalledFilterBar
        packages={packages}
        providers={providers}
        filter={filter}
        onFilterChange={setFilter}
      />
      {loading && packages.length === 0 ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : viewMode === 'table' ? (
        <VirtualizedDataTable
          packages={chipFilteredPackages}
          type="installed"
          pinnedPackages={pinnedPackages}
          bookmarkedPackages={bookmarkedPackages}
          onUninstall={onUninstall}
          onSelect={onSelect}
          onResolveDependencies={onResolveDependencies}
          onPin={onPin}
          onUnpin={onUnpin}
          onBookmark={onBookmark}
        />
      ) : (
        <PackageList
          packages={chipFilteredPackages}
          type="installed"
          pinnedPackages={pinnedPackages}
          bookmarkedPackages={bookmarkedPackages}
          resolvingDependencyKey={resolvingDependencyKey}
          onUninstall={onUninstall}
          onSelect={onSelect}
          onResolveDependencies={onResolveDependencies}
          onPin={onPin}
          onUnpin={onUnpin}
          onBookmark={onBookmark}
          onOpenInstallOptions={onOpenInstallOptions}
        />
      )}
    </>
  );
}
