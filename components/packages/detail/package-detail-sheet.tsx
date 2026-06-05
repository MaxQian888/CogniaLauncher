"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Download,
  ExternalLink,
  FileCode,
  Globe,
  Pin,
  RotateCcw,
  Scale,
  Calendar,
  History as HistoryIcon,
  Loader2,
  GitBranch,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import { usePackageStore } from "@/lib/stores/packages";
import type { PackagesDetailSheetState } from "@/types/packages";
import { usePackageInfoQuery } from "@/hooks/packages/queries";
import { isPackagePinned } from "@/lib/packages";
import type { InstallHistoryQuery, InstallHistoryEntry } from "@/lib/tauri";

interface PackageDetailSheetProps {
  onInstall: (name: string, version?: string, provider?: string) => Promise<void>;
  onRollback?: (name: string, version: string, provider?: string) => Promise<void>;
  onPin?: (name: string, version: string, provider?: string) => Promise<void>;
  onResolveDependencies?: (
    name: string,
    provider?: string,
    version?: string,
  ) => Promise<void>;
  loadHistory?: (query: InstallHistoryQuery) => Promise<InstallHistoryEntry[]>;
}

const SHEET_TAB_VALUES = ["overview", "versions", "dependencies", "history"] as const;
type SheetTab = (typeof SHEET_TAB_VALUES)[number];

export function PackageDetailSheet({
  onInstall,
  onRollback,
  onPin,
  onResolveDependencies,
  loadHistory,
}: PackageDetailSheetProps) {
  const detailSheet = usePackageStore((s) => s.detailSheet);
  const closeDetailSheet = usePackageStore((s) => s.closeDetailSheet);
  const setDetailSheetTab = usePackageStore((s) => s.setDetailSheetTab);
  const setDetailSheetWidth = usePackageStore((s) => s.setDetailSheetWidth);
  const installedPackages = usePackageStore((s) => s.installedPackages);
  const pinnedPackages = usePackageStore((s) => s.pinnedPackages);
  const installing = usePackageStore((s) => s.installing);

  const sheetWidth = detailSheet.widthPx;
  const sheetWidthClass = useMemo(() => `${sheetWidth}px`, [sheetWidth]);

  return (
    <Sheet
      open={detailSheet.open}
      onOpenChange={(open) => {
        if (!open) closeDetailSheet();
      }}
    >
      <SheetContent
        side="right"
        className={cn(
          "flex w-full flex-col gap-0 p-0 sm:max-w-none",
          "data-[state=closed]:duration-200 data-[state=open]:duration-200",
        )}
        style={{ width: sheetWidthClass, maxWidth: "90vw" }}
        data-testid="package-detail-sheet"
      >
        <DetailSheetResizer
          onResize={setDetailSheetWidth}
          currentWidth={sheetWidth}
        />
        {detailSheet.packageName ? (
          <DetailSheetContent
            packageName={detailSheet.packageName}
            provider={detailSheet.provider}
            initialTab={detailSheet.initialTab}
            installedPackages={installedPackages}
            pinnedPackages={pinnedPackages}
            installing={installing}
            onSelectTab={setDetailSheetTab}
            onInstall={onInstall}
            onRollback={onRollback}
            onPin={onPin}
            onResolveDependencies={onResolveDependencies}
            loadHistory={loadHistory}
            onClose={closeDetailSheet}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function DetailSheetResizer({
  onResize,
  currentWidth,
}: {
  onResize: (px: number) => void;
  currentWidth: number;
}) {
  const dragStartRef = useRef<{ x: number; width: number } | null>(null);

  useEffect(() => {
    function handleMove(event: PointerEvent) {
      if (!dragStartRef.current) return;
      const delta = dragStartRef.current.x - event.clientX;
      onResize(dragStartRef.current.width + delta);
    }
    function handleUp() {
      if (!dragStartRef.current) return;
      dragStartRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [onResize]);

  return (
    <div
      className="absolute left-0 top-0 z-10 h-full w-1 cursor-col-resize bg-transparent hover:bg-primary/30 active:bg-primary/40"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize detail panel"
      data-testid="package-detail-sheet-resizer"
      onPointerDown={(event) => {
        dragStartRef.current = { x: event.clientX, width: currentWidth };
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
      }}
    />
  );
}

interface DetailSheetContentProps {
  packageName: string;
  provider: string | null;
  initialTab: PackagesDetailSheetState["initialTab"];
  installedPackages: ReturnType<typeof usePackageStore.getState>["installedPackages"];
  pinnedPackages: string[];
  installing: string[];
  onSelectTab: (tab: PackagesDetailSheetState["initialTab"]) => void;
  onInstall: (name: string, version?: string, provider?: string) => Promise<void>;
  onRollback?: (name: string, version: string, provider?: string) => Promise<void>;
  onPin?: (name: string, version: string, provider?: string) => Promise<void>;
  onResolveDependencies?: (
    name: string,
    provider?: string,
    version?: string,
  ) => Promise<void>;
  loadHistory?: (query: InstallHistoryQuery) => Promise<InstallHistoryEntry[]>;
  onClose: () => void;
}

function DetailSheetContent({
  packageName,
  provider,
  initialTab,
  installedPackages,
  pinnedPackages,
  installing,
  onSelectTab,
  onInstall,
  onRollback,
  onPin,
  onResolveDependencies,
  loadHistory,
  onClose,
}: DetailSheetContentProps) {
  const { t } = useLocale();
  const sanitizedInitialTab: SheetTab = SHEET_TAB_VALUES.includes(initialTab as SheetTab)
    ? (initialTab as SheetTab)
    : "overview";
  const [internalTab, setInternalTab] = useState<SheetTab>(sanitizedInitialTab);
  const [lastSyncedInitial, setLastSyncedInitial] = useState<SheetTab>(sanitizedInitialTab);
  if (sanitizedInitialTab !== lastSyncedInitial) {
    setLastSyncedInitial(sanitizedInitialTab);
    setInternalTab(sanitizedInitialTab);
  }
  const tab = internalTab;
  const [selectedVersionState, setSelectedVersionState] = useState<string>("");

  const infoQuery = usePackageInfoQuery({
    name: packageName,
    provider: provider ?? undefined,
  });

  const info = infoQuery.data;
  const loading = infoQuery.isLoading;

  const defaultVersion = info?.versions?.[0]?.version ?? "";
  const selectedVersion = selectedVersionState || defaultVersion;
  const setSelectedVersion = setSelectedVersionState;

  const historyQuery = useQuery<InstallHistoryEntry[]>({
    queryKey: ["packages", "install-history", packageName, provider],
    queryFn: () => {
      if (!loadHistory) return Promise.resolve([]);
      return loadHistory({ name: packageName, limit: 25 });
    },
    enabled: tab === "history" && Boolean(loadHistory),
    staleTime: 30 * 1000,
  });
  const historyLoading = historyQuery.isLoading;
  const history = historyQuery.data ?? [];

  const installedMatch = installedPackages.find(
    (p) => p.name === packageName && (!provider || p.provider === provider),
  );
  const isInstalled = Boolean(installedMatch);
  const currentVersion = installedMatch?.version;
  const isPinned = isPackagePinned(pinnedPackages, packageName, provider ?? undefined);
  const isInstalling =
    installing.some((entry) => entry === packageName || entry.endsWith(`:${packageName}`));

  const handleInstall = async () => {
    try {
      await onInstall(packageName, selectedVersion || undefined, provider ?? undefined);
      toast.success(
        t("packages.installing", {
          name: packageName,
          version: selectedVersion || "latest",
        }),
      );
      onClose();
    } catch (err) {
      toast.error(t("packages.installFailed", { error: String(err) }));
    }
  };

  const handleRollback = async () => {
    if (!onRollback || !selectedVersion) return;
    try {
      await onRollback(packageName, selectedVersion, provider ?? undefined);
      toast.success(
        t("packages.rollbackSuccess", {
          name: packageName,
          version: selectedVersion,
        }),
      );
    } catch (err) {
      toast.error(t("packages.rollbackFailed", { error: String(err) }));
    }
  };

  const handlePin = async () => {
    if (!onPin || !selectedVersion) return;
    try {
      await onPin(packageName, selectedVersion, provider ?? undefined);
      toast.success(t("packages.pinned", { name: packageName }));
    } catch (err) {
      toast.error(
        t("packages.pinFailed", { name: packageName, error: String(err) }),
      );
    }
  };

  return (
    <>
      <SheetHeader className="border-b p-4 pb-3">
        <SheetTitle className="flex items-center gap-2 pr-8">
          <span className="min-w-0 truncate text-lg" title={packageName}>
            {packageName}
          </span>
          {provider ? (
            <Badge variant="secondary" className="shrink-0">
              {provider}
            </Badge>
          ) : null}
          {isPinned ? (
            <Badge variant="outline" className="shrink-0 gap-1 text-amber-600 dark:text-amber-400">
              <Pin className="h-3 w-3" />
              {t("packages.detail.pinned")}
            </Badge>
          ) : null}
        </SheetTitle>
        <SheetDescription asChild>
          <div className="min-h-[20px]">
            {loading ? (
              <Skeleton className="h-4 w-3/4" />
            ) : (
              info?.description ?? t("packages.noDescriptionAvailable")
            )}
          </div>
        </SheetDescription>
      </SheetHeader>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = value as SheetTab;
          setInternalTab(next);
          onSelectTab(next);
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="mx-4 mt-3 w-fit">
          <TabsTrigger value="overview" data-testid="sheet-tab-overview">
            {t("packages.detail.tabOverview")}
          </TabsTrigger>
          <TabsTrigger value="versions" data-testid="sheet-tab-versions">
            {t("packages.detail.tabVersions")}
          </TabsTrigger>
          <TabsTrigger value="dependencies" data-testid="sheet-tab-dependencies">
            {t("packages.detail.tabDependencies")}
          </TabsTrigger>
          <TabsTrigger value="history" data-testid="sheet-tab-history">
            {t("packages.detail.tabHistory")}
          </TabsTrigger>
        </TabsList>

        <ScrollArea className="min-h-0 flex-1">
          <TabsContent value="overview" className="px-4 py-4">
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : info ? (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-1 gap-3">
                  {info.homepage && (
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-muted-foreground" />
                      <a
                        href={info.homepage}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-500 hover:underline"
                      >
                        {t("packages.homepage")}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                  {info.repository && (
                    <div className="flex items-center gap-2">
                      <FileCode className="h-4 w-4 text-muted-foreground" />
                      <a
                        href={info.repository}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-500 hover:underline"
                      >
                        {t("packages.repository")}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                  {info.license && (
                    <div className="flex items-center gap-2">
                      <Scale className="h-4 w-4 text-muted-foreground" />
                      <span>{info.license}</span>
                    </div>
                  )}
                </div>

                <Separator />

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-medium">
                      {t("packages.selectVersion")}
                    </h4>
                    {isInstalled && currentVersion && (
                      <span className="text-xs text-muted-foreground">
                        {t("packages.currentVersionLabel")}:{" "}
                        <span className="font-mono">{currentVersion}</span>
                      </span>
                    )}
                  </div>
                  <Select value={selectedVersion} onValueChange={setSelectedVersion}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={t("packages.selectVersionPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {info.versions.map((v) => (
                        <SelectItem key={v.version} value={v.version}>
                          <div className="flex items-center gap-2">
                            <span>{v.version}</span>
                            {v.deprecated && (
                              <Badge variant="destructive" className="text-xs">
                                {t("packages.deprecated")}
                              </Badge>
                            )}
                            {v.yanked && (
                              <Badge variant="secondary" className="text-xs">
                                {t("packages.yanked")}
                              </Badge>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground">
                {t("packages.loadFailed")}
              </div>
            )}
          </TabsContent>

          <TabsContent value="versions" className="px-4 py-4">
            {loading ? (
              <Skeleton className="h-32 w-full" />
            ) : info && info.versions.length > 0 ? (
              <div className="space-y-1">
                {info.versions.map((v) => (
                  <div
                    key={v.version}
                    className="flex flex-wrap items-center justify-between gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"
                    data-testid={`sheet-version-${v.version}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono break-all">{v.version}</span>
                      {v.deprecated && (
                        <Badge variant="outline" className="shrink-0 text-xs text-amber-600 dark:text-amber-400">
                          {t("packages.deprecated")}
                        </Badge>
                      )}
                      {v.yanked && (
                        <Badge variant="outline" className="shrink-0 text-xs text-rose-600 dark:text-rose-400">
                          {t("packages.yanked")}
                        </Badge>
                      )}
                      {currentVersion === v.version && (
                        <Badge variant="secondary" className="shrink-0 text-xs">
                          {t("packages.currentVersionLabel")}
                        </Badge>
                      )}
                    </div>
                    {v.release_date && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        {new Date(v.release_date).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground">
                {t("packages.detail.noVersions")}
              </div>
            )}
          </TabsContent>

          <TabsContent value="dependencies" className="px-4 py-4">
            {onResolveDependencies ? (
              <div className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                  {t("packages.detail.dependenciesHint")}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onResolveDependencies(
                      packageName,
                      provider ?? undefined,
                      selectedVersion || undefined,
                    )
                  }
                  data-testid="sheet-resolve-dependencies"
                >
                  <GitBranch className="mr-2 h-4 w-4" />
                  {t("packages.detail.openDependencyTree")}
                </Button>
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground">
                {t("packages.detail.dependenciesPlaceholder")}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="px-4 py-4">
            {historyLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("packages.detail.loadingHistory")}
              </div>
            ) : history.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                {t("packages.noHistory")}
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                {history.map((entry) => (
                  <div
                    key={`${entry.timestamp}-${entry.version}-${entry.action}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border p-2"
                  >
                    <div className="flex items-center gap-2">
                      <HistoryIcon className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-mono">{entry.version}</span>
                      <Badge variant="outline" className="text-xs">
                        {entry.action}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </ScrollArea>
      </Tabs>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 p-3">
        <Button variant="outline" size="sm" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        {isInstalled && onPin && selectedVersion && !isPinned && (
          <Button variant="outline" size="sm" onClick={handlePin} disabled={loading}>
            <Pin className="mr-2 h-4 w-4" />
            {t("packages.pinVersion")}
          </Button>
        )}
        {isInstalled &&
          onRollback &&
          selectedVersion &&
          selectedVersion !== currentVersion && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRollback}
              disabled={loading}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              {t("packages.rollback")}
            </Button>
          )}
        <Button
          size="sm"
          onClick={handleInstall}
          disabled={loading || isInstalling || !info}
          data-testid="sheet-install-button"
        >
          {isInstalling ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-2 h-4 w-4" />
          )}
          {t("packages.installVersion", {
            version: selectedVersion || t("packages.latest"),
          })}
        </Button>
      </div>
    </>
  );
}
