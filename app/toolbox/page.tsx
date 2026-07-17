'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/page-header';
import { useToolbox } from '@/hooks/toolbox/use-toolbox';
import { usePlugins } from '@/hooks/plugins/use-plugins';
import { useToolboxSelection } from '@/hooks/toolbox/use-toolbox-selection';
import { useToolboxRecommendations } from '@/hooks/toolbox/use-toolbox-recommendations';
import { useLocale } from '@/components/providers/locale-provider';
import { useKeyboardShortcuts } from '@/hooks/shared/use-keyboard-shortcuts';
import {
  ToolGrid,
  ToolCategoryNav,
  ToolSearchBar,
  ToolEmptyState,
} from '@/components/toolbox';
import { ToolMobileCategoryNav } from '@/components/toolbox/tool-mobile-category-nav';
import { ToolDetailPanel } from '@/components/toolbox/tool-detail-panel';
import { ToolboxKpiStrip } from '@/components/toolbox/toolbox-kpi-strip';
import { ToolboxChipFilter } from '@/components/toolbox/toolbox-chip-filter';
import { ToolboxSidePanel } from '@/components/toolbox/toolbox-side-panel';
import { ToolboxBatchToolbar } from '@/components/toolbox/toolbox-batch-toolbar';
import { ToolboxClipboardBanner } from '@/components/toolbox/toolbox-clipboard-banner';
import { ToolboxImportExportDialog } from '@/components/toolbox/toolbox-import-export-dialog';
import { KeyboardHelpDialog } from '@/components/ui/keyboard-help-dialog';
import {
  TOOLBOX_CATEGORY_JUMP_ORDER,
  TOOLBOX_SHORTCUT_GROUPS,
} from '@/lib/toolbox/keyboard-shortcuts';
import { TOOL_CATEGORIES } from '@/lib/constants/toolbox';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ToolbarCluster, ToolbarRow, denseToolbarControl } from '@/components/ui/toolbar';
import {
  CheckSquare,
  Download,
  LayoutGrid,
  List,
  MoreHorizontal,
  PanelRight,
  PictureInPicture2,
  Plug,
  ShieldAlert,
  Store,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { getToolboxDetailPath } from '@/lib/toolbox-route';
import { toggleToolboxOverlay } from '@/lib/toolbox/compact-overlay';
import type { ToolCategoryFilter } from '@/types/toolbox';

const VALID_CATEGORY_PARAMS = new Set<string>([
  'all',
  'favorites',
  'recent',
  'most-used',
  ...TOOL_CATEGORIES.map((cat) => cat.id),
]);

export default function ToolboxPage() {
  const router = useRouter();
  const { t } = useLocale();
  const { fetchPlugins } = usePlugins();
  const {
    filteredTools,
    allTools,
    excludedTools,
    categoryToolCounts,
    totalToolCount,
    newToolsCount,
    builtInCount,
    pluginCount,
    recentSevenDayCount,
    dynamicCategories,
    isDesktop,
    favorites,
    recentTools,
    recentTimestampMap,
    mostUsedCount,
    toolUseCounts,
    viewMode,
    selectedCategory,
    chipFilter,
    searchQuery,
    activeToolId,
    toggleFavorite,
    reorderFavorites,
    clearRecentTools,
    clearFavorites,
    setViewMode,
    setCategory,
    setChipFilter,
    setSearchQuery,
    setActiveToolId,
    setHoveredToolId,
  } = useToolbox();
  const {
    isSelecting,
    enterSelection,
    exitSelection,
    toggleSelected,
    selectAll,
    selectedToolIds,
  } = useToolboxSelection();
  const { similar, mostUsed, newest } = useToolboxRecommendations(allTools, toolUseCounts);

  const searchRef = useRef<import('@/components/toolbox/tool-search-bar').ToolSearchBarRef>(null);
  const hasFetchedPluginsRef = useRef(false);

  const [previewToolId, setPreviewToolId] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [importExportTab, setImportExportTab] = useState<'export' | 'import'>('export');
  const [sidePanelSheetOpen, setSidePanelSheetOpen] = useState(false);
  const [navIconOnly, setNavIconOnly] = useState(false);

  const previewedTool = useMemo(
    () => (previewToolId ? allTools.find((tool) => tool.id === previewToolId) ?? null : null),
    [allTools, previewToolId],
  );
  const visibleToolIds = useMemo(() => filteredTools.map((tool) => tool.id), [filteredTools]);

  // Fetch plugins on mount (desktop only)
  useEffect(() => {
    if (!isDesktop || hasFetchedPluginsRef.current) return;
    hasFetchedPluginsRef.current = true;
    fetchPlugins();
  }, [isDesktop, fetchPlugins]);

  // Reverse-sync ?category= from the URL (e.g. detail-page breadcrumb links).
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('category');
    if (param && VALID_CATEGORY_PARAMS.has(param)) {
      setCategory(param as ToolCategoryFilter);
    }
    // Run once on mount; later category changes are user-driven.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tablet (md~lg) collapses the left nav into icon-only mode.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const apply = () => setNavIconOnly(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  const handleOpenFullPage = useCallback(
    (toolId: string) => {
      router.push(getToolboxDetailPath(toolId));
    },
    [router],
  );

  const handleOpenPreview = useCallback((toolId: string) => {
    setPreviewToolId(toolId);
  }, []);

  // Roving keyboard focus over the visible grid.
  const moveActive = useCallback(
    (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => {
      if (visibleToolIds.length === 0) return;
      const currentIndex = activeToolId ? visibleToolIds.indexOf(activeToolId) : -1;
      if (currentIndex === -1) {
        setActiveToolId(visibleToolIds[0]);
        return;
      }
      let columns = 1;
      if (viewMode === 'grid') {
        const root = document.querySelector('[data-testid="tool-grid-root"]');
        if (root) {
          const items = Array.from(root.querySelectorAll<HTMLElement>('[data-tool-id]'));
          const firstTop = items[0]?.offsetTop ?? 0;
          columns = Math.max(1, items.filter((el) => el.offsetTop === firstTop).length);
        }
      }
      const nextIndex = Math.min(
        visibleToolIds.length - 1,
        Math.max(0, currentIndex + dx + dy * columns),
      );
      setActiveToolId(visibleToolIds[nextIndex]);
    },
    [visibleToolIds, activeToolId, setActiveToolId, viewMode],
  );

  const jumpToCategory = useCallback(
    (slot: number) => {
      const order: string[] = [
        ...TOOLBOX_CATEGORY_JUMP_ORDER,
        ...TOOL_CATEGORIES.map((cat) => cat.id),
      ];
      const target = order[slot - 1];
      if (target) setCategory(target as ToolCategoryFilter);
    },
    [setCategory],
  );

  useKeyboardShortcuts({
    shortcuts: [
      { key: '/', action: () => searchRef.current?.focus(), description: 'Focus search' },
      { key: 'ArrowLeft', action: () => moveActive(-1, 0), description: 'Move left' },
      { key: 'ArrowRight', action: () => moveActive(1, 0), description: 'Move right' },
      { key: 'ArrowUp', action: () => moveActive(0, -1), description: 'Move up' },
      { key: 'ArrowDown', action: () => moveActive(0, 1), description: 'Move down' },
      {
        key: 'Enter',
        action: () => {
          if (activeToolId) setPreviewToolId(activeToolId);
        },
        description: 'Open preview',
      },
      {
        key: 'Enter',
        ctrlKey: true,
        action: () => {
          if (activeToolId) handleOpenFullPage(activeToolId);
        },
        description: 'Open full page',
      },
      {
        key: 'f',
        action: () => {
          if (activeToolId) toggleFavorite(activeToolId);
        },
        description: 'Toggle favorite',
      },
      {
        key: 'Escape',
        action: () => {
          if (previewToolId) {
            setPreviewToolId(null);
          } else if (isSelecting) {
            exitSelection();
          }
        },
        description: 'Close preview / exit selection',
      },
      {
        key: '?',
        shiftKey: true,
        action: () => setHelpOpen(true),
        description: 'Show keyboard help',
      },
      ...Array.from({ length: 9 }, (_, i) => ({
        key: String(i + 1),
        action: () => jumpToCategory(i + 1),
        description: `Jump to category ${i + 1}`,
      })),
      {
        key: 'a',
        ctrlKey: true,
        action: () => {
          if (isSelecting) selectAll(visibleToolIds);
        },
        description: 'Select all visible',
      },
    ],
  });

  const emptyType =
    selectedCategory === 'favorites'
      ? 'no-favorites'
      : selectedCategory === 'recent'
        ? 'no-recent'
        : 'no-results';

  // Drag reorder only applies to the plain favorites view — a search/chip
  // narrowed or multi-select grid must not silently rewrite the saved order.
  const canReorderFavorites =
    selectedCategory === 'favorites'
    && chipFilter === 'all'
    && searchQuery.trim().length === 0
    && !isSelecting;

  const emptyRecommendations = useMemo(() => {
    if (emptyType === 'no-favorites') return mostUsed();
    if (emptyType === 'no-recent') return newest();
    return similar(searchQuery);
  }, [emptyType, mostUsed, newest, similar, searchQuery]);

  const openImportExport = useCallback((tab: 'export' | 'import') => {
    setImportExportTab(tab);
    setImportExportOpen(true);
  }, []);

  return (
    <div
      data-testid="toolbox-page-root"
      className="h-full min-h-0 overflow-hidden p-4 md:p-6"
    >
      <div className="flex h-full min-h-0 flex-col gap-4">
        <PageHeader
          title={t('toolbox.title')}
          description={t('toolbox.description')}
          actions={
            <ToolbarRow
              role="toolbar"
              aria-label={t('toolbox.title')}
              className="justify-end"
              data-testid="toolbox-header-toolbar"
            >
              <ToolbarCluster data-testid="toolbox-header-selection-group">
                <Button
                  variant={isSelecting ? 'destructive' : 'outline'}
                  size="sm"
                  className={`${denseToolbarControl.button} gap-1.5`}
                  data-testid="toolbox-toggle-selection"
                  onClick={isSelecting ? exitSelection : enterSelection}
                >
                  {isSelecting ? (
                    <X className="h-3.5 w-3.5" />
                  ) : (
                    <CheckSquare className="h-3.5 w-3.5" />
                  )}
                  {isSelecting ? t('toolbox.batch.exit') : t('toolbox.batch.enter')}
                </Button>
              </ToolbarCluster>
              <ToolbarCluster data-testid="toolbox-header-more-group">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className={denseToolbarControl.button}
                      data-testid="toolbox-more-menu"
                      aria-label={t('toolbox.importExport.menuLabel')}
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      data-testid="toolbox-menu-export"
                      onSelect={() => openImportExport('export')}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t('toolbox.importExport.export')}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      data-testid="toolbox-menu-import"
                      onSelect={() => openImportExport('import')}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {t('toolbox.importExport.import')}
                    </DropdownMenuItem>
                    {isDesktop && (
                      <DropdownMenuItem
                        data-testid="toolbox-menu-overlay"
                        onSelect={() => void toggleToolboxOverlay()}
                      >
                        <PictureInPicture2 className="h-3.5 w-3.5" />
                        {t('toolbox.overlay.title')}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </ToolbarCluster>
              <ToolbarCluster
                data-testid="toolbox-header-sidepanel-group"
                className="lg:hidden"
              >
                <Sheet open={sidePanelSheetOpen} onOpenChange={setSidePanelSheetOpen}>
                  <SheetTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className={denseToolbarControl.button}
                      data-testid="toolbox-sidepanel-trigger"
                      aria-label={t('toolbox.sidePanel.toggleButton')}
                    >
                      <PanelRight className="h-3.5 w-3.5" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="bottom" className="h-[70vh] p-4">
                    <SheetHeader className="p-0 pb-2">
                      <SheetTitle className="text-sm">
                        {t('toolbox.sidePanel.heading')}
                      </SheetTitle>
                    </SheetHeader>
                    <ToolboxSidePanel
                      onOpenPreview={(id) => {
                        setSidePanelSheetOpen(false);
                        handleOpenPreview(id);
                      }}
                      onOpenFullPage={handleOpenFullPage}
                      onShowShortcuts={() => {
                        setSidePanelSheetOpen(false);
                        setHelpOpen(true);
                      }}
                    />
                  </SheetContent>
                </Sheet>
              </ToolbarCluster>
              {isDesktop && (
                <ToolbarCluster data-testid="toolbox-header-market-group">
                  <Button
                    variant="outline"
                    size="sm"
                    className={`${denseToolbarControl.button} gap-1.5`}
                    asChild
                  >
                    <Link href="/toolbox/market">
                      <Store className="h-3.5 w-3.5" />
                      {t('toolbox.marketplace.title')}
                    </Link>
                  </Button>
                </ToolbarCluster>
              )}
              {isDesktop && (
                <ToolbarCluster data-testid="toolbox-header-plugins-group">
                  <Button
                    variant="outline"
                    size="sm"
                    className={`${denseToolbarControl.button} gap-1.5`}
                    asChild
                  >
                    <Link href="/toolbox/plugins">
                      <Plug className="h-3.5 w-3.5" />
                      {t('toolbox.plugin.title')}
                    </Link>
                  </Button>
                </ToolbarCluster>
              )}
              <ToolbarCluster data-testid="toolbox-header-view-group" compact>
                <ToggleGroup
                  type="single"
                  value={viewMode}
                  onValueChange={(v) => { if (v) setViewMode(v as 'grid' | 'list'); }}
                  size="default"
                  spacing={0}
                  className="bg-transparent"
                >
                  <ToggleGroupItem
                    value="grid"
                    aria-label={t('toolbox.viewMode.grid')}
                    className={denseToolbarControl.toggleIconItem}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="list"
                    aria-label={t('toolbox.viewMode.list')}
                    className={denseToolbarControl.toggleIconItem}
                  >
                    <List className="h-4 w-4" />
                  </ToggleGroupItem>
                </ToggleGroup>
              </ToolbarCluster>
            </ToolbarRow>
          }
        />

        <ToolboxKpiStrip
          className="shrink-0"
          totalTools={totalToolCount}
          builtInCount={builtInCount}
          pluginCount={pluginCount}
          favoritesCount={favorites.length}
          recentSevenDayCount={recentSevenDayCount}
          newToolsCount={newToolsCount}
          onJumpFavorites={() => {
            setCategory('favorites');
            setChipFilter('all');
          }}
          onJumpRecent={() => {
            setCategory('recent');
            setChipFilter('all');
          }}
          onJumpNew={() => setChipFilter('new')}
        />

        <ToolboxChipFilter
          className="shrink-0"
          selectedCategory={selectedCategory}
          chipFilter={chipFilter}
          onCategoryChange={setCategory}
          onChipFilterChange={setChipFilter}
          counts={{
            favorites: favorites.length,
            recent: recentTools.length,
            'most-used': mostUsedCount,
            new: newToolsCount,
            builtin: builtInCount,
            plugin: pluginCount,
          }}
        />

        <div className="flex shrink-0 items-center gap-2">
          <ToolMobileCategoryNav
            selectedCategory={selectedCategory}
            onSelectCategory={setCategory}
            categoryToolCounts={categoryToolCounts}
            totalToolCount={totalToolCount}
            favoritesCount={favorites.length}
            recentCount={recentTools.length}
            mostUsedCount={mostUsedCount}
            dynamicCategories={dynamicCategories}
          />
          <ToolSearchBar
            ref={searchRef}
            value={searchQuery}
            onChange={setSearchQuery}
            resultCount={filteredTools.length}
            className="flex-1"
          />
        </div>

        <ToolboxClipboardBanner allTools={allTools} />

        {excludedTools.length > 0 && selectedCategory === 'all' && searchQuery.trim().length === 0 && (
          <Alert className="shrink-0 border-amber-400 bg-amber-100/60 text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>{t('toolbox.plugin.excludedToolsTitle')}</AlertTitle>
            <AlertDescription className="space-y-2 text-xs">
              <p>{t('toolbox.plugin.excludedToolsDesc', { count: excludedTools.length })}</p>
              <div className="space-y-1">
                {excludedTools.slice(0, 3).map((item) => (
                  <p key={item.toolId} className="font-mono break-all">
                    {item.name}: {item.reason}
                  </p>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/toolbox/plugins" className="underline underline-offset-4">
                  {t('toolbox.plugin.excludedToolsOpenPlugins')}
                </Link>
                <Link
                  href="/toolbox/plugins"
                  className="underline underline-offset-4"
                  data-testid="toolbox-excluded-view-reason"
                >
                  {t('toolbox.excludedAlertViewReason')}
                </Link>
              </div>
            </AlertDescription>
          </Alert>
        )}

        <div
          data-testid="toolbox-content-shell"
          className="flex min-h-0 flex-1 gap-4 overflow-hidden"
        >
          <div
            className={`hidden min-h-0 shrink-0 overflow-hidden md:flex md:flex-col ${
              navIconOnly ? 'w-14' : 'w-56'
            }`}
            data-testid="toolbox-left-nav"
            data-icononly={navIconOnly}
          >
            <ToolCategoryNav
              selectedCategory={selectedCategory}
              onSelectCategory={setCategory}
              categoryToolCounts={categoryToolCounts}
              totalToolCount={totalToolCount}
              favoritesCount={favorites.length}
              recentCount={recentTools.length}
              mostUsedCount={mostUsedCount}
              dynamicCategories={dynamicCategories}
              iconOnly={navIconOnly}
              onClearRecent={clearRecentTools}
              onClearFavorites={clearFavorites}
            />
          </div>

          <div
            data-testid="toolbox-list-scroll-area"
            className="min-h-0 min-w-0 flex-1 overflow-y-auto pr-1"
          >
            {filteredTools.length > 0 ? (
              <ToolGrid
                tools={filteredTools}
                favorites={favorites}
                viewMode={viewMode}
                onToggleFavorite={toggleFavorite}
                onOpen={handleOpenPreview}
                toolUseCounts={toolUseCounts}
                recentTimestampMap={recentTimestampMap}
                activeToolId={activeToolId}
                onHoverTool={setHoveredToolId}
                onOpenFullPage={handleOpenFullPage}
                isSelecting={isSelecting}
                selectedToolIds={selectedToolIds}
                onToggleSelected={toggleSelected}
                onReorder={canReorderFavorites ? reorderFavorites : undefined}
              />
            ) : (
              <ToolEmptyState
                type={emptyType}
                recommendations={emptyRecommendations}
                onOpenRecommendation={handleOpenPreview}
                actions={
                  <>
                    {searchQuery.trim().length > 0 && (
                      <Button size="sm" variant="outline" onClick={() => setSearchQuery('')}>
                        {t('toolbox.marketplace.clearSearch')}
                      </Button>
                    )}
                    {isDesktop && (
                      <Button size="sm" asChild>
                        <Link href="/toolbox/market">{t('toolbox.assistance.browseMarketplace')}</Link>
                      </Button>
                    )}
                    {excludedTools.length > 0 && (
                      <Button size="sm" variant="outline" asChild>
                        <Link href="/toolbox/plugins">{t('toolbox.plugin.excludedToolsOpenPlugins')}</Link>
                      </Button>
                    )}
                  </>
                }
              />
            )}
          </div>

          <aside
            data-testid="toolbox-right-panel"
            className="hidden w-72 min-h-0 shrink-0 overflow-hidden lg:flex lg:flex-col"
          >
            <ToolboxSidePanel
              onOpenPreview={handleOpenPreview}
              onOpenFullPage={handleOpenFullPage}
              onShowShortcuts={() => setHelpOpen(true)}
            />
          </aside>
        </div>
      </div>

      <ToolDetailPanel
        tool={previewedTool}
        open={previewToolId !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewToolId(null);
        }}
      />

      <KeyboardHelpDialog
        open={helpOpen}
        onOpenChange={setHelpOpen}
        titleKey="toolbox.shortcuts.title"
        descriptionKey="toolbox.shortcuts.description"
        groups={TOOLBOX_SHORTCUT_GROUPS}
      />

      <ToolboxImportExportDialog
        key={importExportTab}
        open={importExportOpen}
        onOpenChange={setImportExportOpen}
        defaultTab={importExportTab}
      />

      <ToolboxBatchToolbar visibleToolIds={visibleToolIds} />
    </div>
  );
}
