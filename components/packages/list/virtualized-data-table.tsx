"use client";

import { useRef, useMemo, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Pin,
  Star,
  Download,
  Trash2,
  Info,
  Loader2,
  ChevronDown,
  MoreHorizontal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import { usePackageStore } from "@/lib/stores/packages";
import {
  getPackageKey,
  isPackageBookmarked,
  isPackagePinned,
} from "@/lib/packages";
import type { InstalledPackage, PackageSummary } from "@/lib/tauri";

export type DataTableType = "installed" | "search";

interface VirtualizedDataTableProps {
  packages: Array<InstalledPackage | PackageSummary>;
  type: DataTableType;
  installing?: string[];
  pinnedPackages?: string[];
  bookmarkedPackages?: string[];
  onInstall?: (name: string) => void;
  onUninstall?: (name: string) => void;
  onSelect?: (pkg: PackageSummary | InstalledPackage) => void;
  onPin?: (name: string, version?: string, provider?: string) => void;
  onUnpin?: (name: string, provider?: string) => void;
  onBookmark?: (name: string, provider?: string) => void;
  onResolveDependencies?: (
    pkg: PackageSummary | InstalledPackage,
    source: "installed" | "search",
  ) => void;
  selectable?: boolean;
}

const ROW_HEIGHT = 40;

function formatDate(value: string | undefined | null): string {
  if (!value) return "—";
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return value;
  return new Date(ts).toLocaleDateString();
}

function isInstalledPackage(
  pkg: InstalledPackage | PackageSummary,
): pkg is InstalledPackage {
  return "installed_at" in pkg;
}

export function VirtualizedDataTable({
  packages,
  type,
  installing = [],
  pinnedPackages = [],
  bookmarkedPackages = [],
  onInstall,
  onUninstall,
  onSelect,
  onPin,
  onUnpin,
  onBookmark,
  onResolveDependencies,
  selectable = true,
}: VirtualizedDataTableProps) {
  const { t } = useLocale();
  const scrollRef = useRef<HTMLDivElement>(null);
  const focusedRowKey = usePackageStore((s) => s.focusedRowKey);
  const setFocusedRowKey = usePackageStore((s) => s.setFocusedRowKey);
  const selectedPackages = usePackageStore((s) => s.selectedPackages);
  const togglePackageSelection = usePackageStore((s) => s.togglePackageSelection);
  const openDetailSheet = usePackageStore((s) => s.openDetailSheet);

  const rowKeys = useMemo(
    () => packages.map((p) => getPackageKey(p)),
    [packages],
  );

  const rowVirtualizer = useVirtualizer({
    count: packages.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  if (packages.length === 0) {
    return (
      <Empty className="border-none py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ChevronDown className="rotate-180 opacity-40" />
          </EmptyMedia>
          <EmptyTitle>
            {type === "search"
              ? t("packages.noResults")
              : t("packages.noPackagesInstalled")}
          </EmptyTitle>
          <EmptyDescription>
            {type === "search"
              ? t("packages.searchTips")
              : t("packages.description")}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-md border" data-testid={`packages-table-${type}`}>
      <div className="grid grid-cols-[24px_minmax(160px,2fr)_120px_120px_140px_140px_120px] items-center gap-2 border-b bg-muted/30 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        <span aria-hidden />
        <span>{t("packages.table.name")}</span>
        <span>{t("packages.table.version")}</span>
        <span>{t("packages.table.provider")}</span>
        <span>{t("packages.table.license")}</span>
        <span>
          {type === "installed"
            ? t("packages.table.installedAt")
            : t("packages.table.latest")}
        </span>
        <span className="text-right">{t("packages.table.actions")}</span>
      </div>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto"
        data-testid="packages-table-scroll"
      >
        <div
          style={{ height: rowVirtualizer.getTotalSize(), position: "relative" }}
        >
          {rowVirtualizer.getVirtualItems().map((virtual) => {
            const pkg = packages[virtual.index];
            const key = rowKeys[virtual.index];
            const isInstalled = isInstalledPackage(pkg);
            const versionLabel = isInstalled
              ? pkg.version
              : pkg.latest_version ?? "—";
            const isFocused = key === focusedRowKey;
            const isChecked = selectedPackages.includes(key);
            const isPinned = isPackagePinned(pinnedPackages, pkg.name, pkg.provider);
            const isBookmarked = isPackageBookmarked(
              bookmarkedPackages,
              pkg.name,
              pkg.provider,
            );
            const isBusy =
              installing.includes(pkg.name) ||
              installing.includes(`${pkg.provider}:${pkg.name}`);

            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFocusedRowKey(key);
                  onSelect?.(pkg);
                  openDetailSheet({
                    packageName: pkg.name,
                    provider: pkg.provider,
                    initialTab: "overview",
                  });
                }}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: virtual.size,
                  transform: `translateY(${virtual.start}px)`,
                }}
                data-testid={`table-row-${key}`}
                data-focused={isFocused}
                className={cn(
                  "grid w-full grid-cols-[24px_minmax(160px,2fr)_120px_120px_140px_140px_120px] items-center gap-2 px-3 text-left text-sm transition-colors hover:bg-accent/30",
                  isFocused && "bg-accent/40 ring-1 ring-inset ring-primary/40",
                )}
              >
                <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
                  {selectable ? (
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={() => togglePackageSelection(key)}
                      aria-label={t("packages.select")}
                    />
                  ) : null}
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  {isPinned ? (
                    <Pin className="h-3 w-3 shrink-0 text-amber-500" aria-hidden />
                  ) : null}
                  {isBookmarked ? (
                    <Star className="h-3 w-3 shrink-0 fill-yellow-400 text-yellow-500" aria-hidden />
                  ) : null}
                  <span className="truncate font-medium" title={pkg.name}>
                    {pkg.name}
                  </span>
                </div>
                <div className="font-mono text-xs text-muted-foreground">
                  {versionLabel}
                </div>
                <div className="truncate">
                  <Badge variant="outline" className="text-[10px]">
                    {pkg.provider}
                  </Badge>
                </div>
                <div className="truncate text-xs text-muted-foreground">—</div>
                <div className="truncate text-xs text-muted-foreground">
                  {isInstalled
                    ? formatDate(pkg.installed_at)
                    : isInstalled === false
                      ? "—"
                      : "—"}
                </div>
                <div
                  className="flex items-center justify-end gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <RowActionsButtons
                    pkg={pkg}
                    type={type}
                    isInstalled={isInstalled}
                    isBusy={isBusy}
                    isPinned={isPinned}
                    isBookmarked={isBookmarked}
                    onInstall={onInstall}
                    onUninstall={onUninstall}
                    onSelect={onSelect}
                    onPin={onPin}
                    onUnpin={onUnpin}
                    onBookmark={onBookmark}
                    onResolveDependencies={onResolveDependencies}
                    onOpenDetail={() =>
                      openDetailSheet({
                        packageName: pkg.name,
                        provider: pkg.provider,
                        initialTab: "overview",
                      })
                    }
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface RowActionsProps {
  pkg: InstalledPackage | PackageSummary;
  type: DataTableType;
  isInstalled: boolean;
  isBusy: boolean;
  isPinned: boolean;
  isBookmarked: boolean;
  onInstall?: (name: string) => void;
  onUninstall?: (name: string) => void;
  onSelect?: (pkg: PackageSummary | InstalledPackage) => void;
  onPin?: (name: string, version?: string, provider?: string) => void;
  onUnpin?: (name: string, provider?: string) => void;
  onBookmark?: (name: string, provider?: string) => void;
  onResolveDependencies?: (
    pkg: PackageSummary | InstalledPackage,
    source: "installed" | "search",
  ) => void;
  onOpenDetail?: () => void;
}

function RowActionsButtons({
  pkg,
  type,
  isInstalled,
  isBusy,
  isPinned,
  isBookmarked,
  onInstall,
  onUninstall,
  onSelect,
  onPin,
  onUnpin,
  onBookmark,
  onResolveDependencies,
  onOpenDetail,
}: RowActionsProps) {
  const { t } = useLocale();
  const [confirmUninstall, setConfirmUninstall] = useState(false);

  const primaryAction =
    type === "search" && !isInstalled ? (
      <Button
        size="sm"
        variant="ghost"
        className="h-7 px-2"
        disabled={isBusy}
        onClick={(event) => {
          event.stopPropagation();
          onInstall?.(pkg.name);
        }}
        data-testid={`table-install-${pkg.name}`}
      >
        {isBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
      </Button>
    ) : type === "installed" ? (
      <>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-destructive hover:text-destructive"
          disabled={isBusy}
          onClick={(event) => {
            event.stopPropagation();
            if (confirmUninstall) {
              onUninstall?.(pkg.name);
              setConfirmUninstall(false);
            } else {
              setConfirmUninstall(true);
              setTimeout(() => setConfirmUninstall(false), 3000);
            }
          }}
          data-testid={`table-uninstall-${pkg.name}`}
        >
          {isBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : confirmUninstall ? (
            <span className="text-xs font-semibold">{t("common.confirm")}</span>
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
        </Button>
      </>
    ) : null;

  return (
    <>
      {primaryAction}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-1"
            data-testid={`table-row-actions-${pkg.name}`}
            onClick={(event) => event.stopPropagation()}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {onOpenDetail ? (
            <DropdownMenuItem onSelect={onOpenDetail}>
              <Info className="mr-2 h-3.5 w-3.5" />
              {t("packages.quickView")}
            </DropdownMenuItem>
          ) : null}
          {isInstalled ? (
            isPinned ? (
              <DropdownMenuItem onSelect={() => onUnpin?.(pkg.name, pkg.provider)}>
                <Pin className="mr-2 h-3.5 w-3.5" />
                {t("packages.unpinVersion")}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onSelect={() => {
                  const version = "version" in pkg ? pkg.version : undefined;
                  onPin?.(pkg.name, version, pkg.provider);
                }}
              >
                <Pin className="mr-2 h-3.5 w-3.5" />
                {t("packages.pinVersion")}
              </DropdownMenuItem>
            )
          ) : null}
          {onBookmark ? (
            <DropdownMenuItem onSelect={() => onBookmark(pkg.name, pkg.provider)}>
              <Star className="mr-2 h-3.5 w-3.5" />
              {isBookmarked
                ? t("packages.removeBookmark")
                : t("packages.addBookmark")}
            </DropdownMenuItem>
          ) : null}
          {onResolveDependencies ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() =>
                  onResolveDependencies(
                    pkg,
                    type === "installed" ? "installed" : "search",
                  )
                }
              >
                {t("packages.resolveDependencies")}
              </DropdownMenuItem>
            </>
          ) : null}
          {onSelect ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onSelect(pkg)}>
                <Info className="mr-2 h-3.5 w-3.5" />
                {t("packages.quickView")}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
