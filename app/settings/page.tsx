"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ToolbarRow, ToolbarCluster } from "@/components/ui/toolbar";
import {
  DashboardMetricGrid,
  DashboardMetricItem,
  DashboardStatusBadge,
} from "@/components/dashboard/dashboard-primitives";
import { useSettings } from "@/hooks/settings/use-settings";
import { useLocale } from "@/components/providers/locale-provider";
import { useSettingsStore, type AppSettings } from "@/lib/stores/settings";
import { isTauri } from "@/lib/tauri";
import {
  useSettingsShortcuts,
  useSectionNavigation,
} from "@/hooks/settings/use-settings-shortcuts";
import { useUnsavedChanges } from "@/hooks/settings/use-unsaved-changes";
import { useSettingsController } from "@/hooks/settings/use-settings-controller";
import {
  useSettingsSearch,
  useActiveSection,
} from "@/hooks/settings/use-settings-search";
import {
  SettingsSkeleton,
  SettingsActionBar,
  SettingsOnboardingBanner,
  SettingsShortcutsHelpDialog,
  SettingsConflictDialog,
  GeneralSection,
  NetworkSection,
  SecuritySection,
  MirrorsSection,
  AppearanceSection,
  ShortcutsSection,
  UpdatesSection,
  TraySection,
  EnvVarSection,
  PathsSection,
  StartupSection,
  BackupSection,
  ProviderDeepLinkSection,
  SystemInfoDeepLinkSection,
  OnboardingSection,
  type SectionChromeProps,
} from "@/components/settings";
import { SettingsSearch } from "@/components/settings/settings-search";
import { SettingsNav } from "@/components/settings/settings-nav";
import { PageHeader } from "@/components/layout/page-header";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertCircle,
  Save,
  RotateCcw,
  Download,
  Upload,
  ClipboardPaste,
  Copy,
  ChevronDown,
  PanelLeft,
  Undo2,
  RefreshCw,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  SETTINGS_REGISTRY,
  type SettingsSection,
} from "@/lib/constants/settings-registry";
import {
  appSettingKeyToConfigKey,
  appSettingValueToConfigValue,
} from "@/lib/settings/app-settings-mapping";
import { RUNTIME_TRAY_MANAGED_APP_SETTING_KEYS } from "@/hooks/settings/use-settings-draft";
import {
  DEFAULT_SIDEBAR_ITEM_ORDER,
  moveSidebarItem,
  splitSidebarItemOrder,
  type PrimarySidebarItemId,
  type SecondarySidebarItemId,
} from "@/lib/sidebar/order";
import { SETTINGS_SECTION_IDS } from "@/lib/settings/section-utils";

export default function SettingsPage() {
  const {
    config,
    loading,
    error,
    fetchConfig,
    updateConfigValue,
    resetConfig,
    platformInfo,
    fetchPlatformInfo,
  } = useSettings();
  const { appSettings, setAppSettings, cogniaDir } = useSettingsStore();
  const { t } = useLocale();
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<
    Set<SettingsSection>
  >(new Set());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isDesktopRuntime = isTauri();

  // Settings controller facade: draft (two-snapshot model, save/retry,
  // section resets), appearance controls, import/export and conflicts.
  const controller = useSettingsController({
    config,
    fetchConfig,
    updateConfigValue,
    resetConfig,
    appSettings,
    setAppSettings,
    isDesktopRuntime,
    fileInputRef,
    t,
  });
  const settingsDefaults = controller.defaults;
  const settingsConflict = controller.conflict;
  const {
    conflictDialogOpen,
    openConflictDialog,
    closeConflictDialog,
    handleResetSection,
    handleReset,
  } = controller;
  const {
    localConfig,
    originalConfig,
    validationErrors,
    saving,
    failedSaveKeys,
    draftConflictKeys,
    hasChanges,
    modifiedSearchKeys,
    totalPendingChanges,
    sectionHasDraftState,
    hasValidationErrors,
    handleChange,
    handleResetSettingToDefault,
    handleSave,
    handleRetryFailedSaves,
    handleDiscardChanges,
  } = controller.draft;
  const {
    importPreview,
    handleConfirmImport,
    handleCancelImportPreview,
    handleExport,
    handleExportToClipboard,
    handleImport,
    handleImportFromClipboard,
  } = controller.importExport;
  const {
    theme,
    locale,
    accentColor,
    chartColorTheme,
    interfaceRadius,
    interfaceDensity,
    reducedMotion,
    windowEffect,
    windowEffectRuntime,
    presets,
    activePresetId,
    hasAppearancePresetDivergence,
    handleThemeChange,
    handleLocaleChange,
    handleAccentColorChange,
    handleChartColorThemeChange,
    handleInterfaceRadiusChange,
    handleInterfaceDensityChange,
    handleReducedMotionChange,
    handleWindowEffectChange,
    setActivePresetId,
    handleApplyAppearancePreset,
    handleSaveAppearancePreset,
    handleRenameAppearancePreset,
    handleDeleteAppearancePreset,
  } = controller.appearance;

  // Section navigation
  const { activeSection, setActiveSection, scrollToSection } =
    useActiveSection(SETTINGS_SECTION_IDS);
  const { navigateSection, jumpToSection } = useSectionNavigation({
    sectionIds: SETTINGS_SECTION_IDS,
    activeSection,
    setActiveSection,
  });
  // Search functionality
  const search = useSettingsSearch({
    t,
    showAdvanced: true,
    showTauriOnly: isTauri(),
    modifiedKeys: modifiedSearchKeys,
  });

  useUnsavedChanges("settings-page", hasChanges);

  useEffect(() => {
    const loadData = async () => {
      const shouldFetchConfig = Object.keys(config).length === 0;
      await Promise.all([
        shouldFetchConfig ? fetchConfig() : Promise.resolve(config),
        fetchPlatformInfo(),
      ]);
      setInitialLoadComplete(true);
    };
    loadData();
  }, [config, fetchConfig, fetchPlatformInfo]);

  const focusSearchTarget = useCallback(
    (settingKey: string, focusId?: string, attempt = 0) => {
      // Named inner function so the retry recursion doesn't reference the
      // outer useCallback binding before it is initialized.
      const tryFocus = (currentAttempt: number) => {
        const candidateIds =
          focusId && focusId !== settingKey
            ? [focusId, settingKey]
            : [focusId ?? settingKey];

        for (const id of candidateIds) {
          const element = document.getElementById(id);
          if (!element) continue;
          element.focus();
          element.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }

        if (currentAttempt >= 8) {
          return;
        }

        window.setTimeout(() => {
          tryFocus(currentAttempt + 1);
        }, 40);
      };

      tryFocus(attempt);
    },
    [],
  );

  // Navigate to setting from search
  const handleNavigateToSetting = useCallback(
    (section: SettingsSection, key: string, focusId?: string) => {
      // Expand the section if collapsed
      setCollapsedSections((prev) => {
        const next = new Set(prev);
        next.delete(section);
        return next;
      });

      // Clear search
      search.clearSearch();

      // Wait for tab switch to render, then scroll and focus
      window.setTimeout(() => {
        scrollToSection(section);
        focusSearchTarget(key, focusId);
      }, 50);
    },
    [focusSearchTarget, scrollToSection, search],
  );

  const handleMobileSectionSelect = useCallback(
    (section: SettingsSection) => {
      window.setTimeout(() => scrollToSection(section), 50);
      setMobileNavOpen(false);
    },
    [scrollToSection],
  );

  // Focus search handler
  const handleFocusSearch = useCallback(() => {
    searchInputRef.current?.focus();
  }, []);

  // Section collapse handler
  const handleSectionOpenChange = useCallback(
    (sectionId: SettingsSection, open: boolean) => {
      setCollapsedSections((prev) => {
        const next = new Set(prev);
        if (open) {
          next.delete(sectionId);
        } else {
          next.add(sectionId);
        }
        return next;
      });
    },
    [],
  );

  // See-also chip navigation: resolve the target definition and reuse the
  // search-result scroll/expand/focus plumbing.
  const handleNavigateRelated = useCallback(
    (key: string) => {
      const def = SETTINGS_REGISTRY.find((s) => s.key === key);
      if (def) {
        handleNavigateToSetting(def.section, def.key, def.focusId);
      }
    },
    [handleNavigateToSetting],
  );

  useSettingsShortcuts({
    onSave: handleSave,
    onReset: handleReset,
    onEscape: hasChanges
      ? handleDiscardChanges
      : search.isSearching
        ? search.clearSearch
        : undefined,
    onFocusSearch: handleFocusSearch,
    onNavigateSection: navigateSection,
    onJumpToSection: jumpToSection,
    onShowHelp: () => setShortcutsHelpOpen(true),
    enabled: true,
    hasChanges,
    isLoading: loading || saving,
  });

  const handleAppSettingsChange = useCallback(
    async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setAppSettings({ [key]: value });

      const configKey = appSettingKeyToConfigKey(key);
      const configValue = appSettingValueToConfigValue(key, value);
      if (!configKey || configValue === null) {
        return;
      }

      if (RUNTIME_TRAY_MANAGED_APP_SETTING_KEYS.has(key)) {
        return;
      }

      try {
        await updateConfigValue(configKey, configValue);
        controller.draft.markKeySaved(configKey);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        controller.draft.markKeySaveFailed(configKey, message);
        toast.error(`${t("settings.saveFailed")}: ${message}`);
      }
    },
    [setAppSettings, updateConfigValue, controller.draft, t],
  );

  const sidebarOrder = useMemo(
    () => splitSidebarItemOrder(appSettings.sidebarItemOrder),
    [appSettings.sidebarItemOrder],
  );

  const handleMovePrimarySidebarItem = useCallback(
    (itemId: PrimarySidebarItemId, direction: "up" | "down") => {
      setAppSettings({
        sidebarItemOrder: moveSidebarItem(
          appSettings.sidebarItemOrder,
          itemId,
          direction,
        ),
      });
    },
    [appSettings.sidebarItemOrder, setAppSettings],
  );

  const handleMoveSecondarySidebarItem = useCallback(
    (itemId: SecondarySidebarItemId, direction: "up" | "down") => {
      setAppSettings({
        sidebarItemOrder: moveSidebarItem(
          appSettings.sidebarItemOrder,
          itemId,
          direction,
        ),
      });
    },
    [appSettings.sidebarItemOrder, setAppSettings],
  );

  const handleResetSidebarOrder = useCallback(() => {
    setAppSettings({ sidebarItemOrder: [...DEFAULT_SIDEBAR_ITEM_ORDER] });
    toast.success(t("settings.sidebarOrderResetSuccess"));
  }, [setAppSettings, t]);

  const canSave = hasChanges && !loading && !saving && !hasValidationErrors();
  const canReset = !loading && !saving;

  return (
    <main className="p-4 md:p-6 space-y-6" aria-labelledby="settings-title">
      <PageHeader
        title={<span id="settings-title">{t("settings.title")}</span>}
        description={t("settings.description")}
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImport}
              className="hidden"
              aria-label={t("settings.importSettings")}
            />
            <ToolbarRow>
              <ToolbarCluster compact>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-9">
                      <Upload className="h-4 w-4 mr-1.5" aria-hidden="true" />
                      {t("settings.import")}
                      <ChevronDown className="h-3 w-3 ml-1 opacity-50" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                      <Upload className="h-4 w-4 mr-2" />
                      {t("settings.importFromFile")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleImportFromClipboard}>
                      <ClipboardPaste className="h-4 w-4 mr-2" />
                      {t("settings.importFromClipboard")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-9">
                      <Download className="h-4 w-4 mr-1.5" aria-hidden="true" />
                      {t("settings.export")}
                      <ChevronDown className="h-3 w-3 ml-1 opacity-50" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={handleExport}>
                      <Download className="h-4 w-4 mr-2" />
                      {t("settings.exportAsFile")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleExportToClipboard}>
                      <Copy className="h-4 w-4 mr-2" />
                      {t("settings.exportToClipboard")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </ToolbarCluster>
              <ToolbarCluster compact>
                {hasChanges && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9"
                    onClick={handleDiscardChanges}
                  >
                    <Undo2 className="h-4 w-4 mr-1.5" aria-hidden="true" />
                    {t("settings.discard")}
                  </Button>
                )}
                {failedSaveKeys.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9"
                    onClick={handleRetryFailedSaves}
                    disabled={saving}
                  >
                    <RefreshCw className="h-4 w-4 mr-1.5" aria-hidden="true" />
                    {t("settings.retryFailedOnly")}
                  </Button>
                )}
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-9" disabled={!canReset}>
                      <RotateCcw className="h-4 w-4 mr-1.5" aria-hidden="true" />
                      {t("common.reset")}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {t("settings.resetConfirmTitle")}
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        {t("settings.resetConfirmDesc")}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleReset}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        {t("common.reset")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button size="sm" className="h-9" onClick={() => void handleSave(false)} disabled={!canSave}>
                  <Save className="h-4 w-4 mr-1.5" aria-hidden="true" />
                  {saving ? t("settings.saving") : t("settings.saveChanges")}
                  {hasChanges && (
                    <DashboardStatusBadge tone="warning" className="ml-1.5">
                      {totalPendingChanges}
                    </DashboardStatusBadge>
                  )}
                </Button>
              </ToolbarCluster>
            </ToolbarRow>
          </>
        }
      />

      <SettingsOnboardingBanner t={t} />

      <AlertDialog
        open={Boolean(importPreview)}
        onOpenChange={(open) => {
          if (!open) handleCancelImportPreview();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("settings.importPreviewTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings.importPreviewDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {importPreview && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                {t("settings.importPreviewChangedCount", {
                  count: importPreview.diff.changedKeys.length,
                })}
              </p>
              {importPreview.diff.affectedSections.length > 0 && (
                <p className="text-muted-foreground">
                  {t("settings.importPreviewAffectedSections")}:{" "}
                  {importPreview.diff.affectedSections
                    .map((section) => t(`settings.sections.${section}`))
                    .join(", ")}
                </p>
              )}
              {importPreview.diff.changedKeys.length > 0 && (
                <div className="rounded-md border bg-muted/40 p-2 text-xs">
                  {importPreview.diff.changedKeys.slice(0, 6).join(", ")}
                  {importPreview.diff.changedKeys.length > 6 ? ", ..." : ""}
                </div>
              )}
              {importPreview.diff.skippedBackendConfig && (
                <p className="text-amber-600 dark:text-amber-400">
                  {t("settings.importPreviewBackendSkipped")}
                </p>
              )}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelImportPreview}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmImport}>
              {t("settings.importConfirmApply")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {(hasChanges || draftConflictKeys.length > 0 || failedSaveKeys.length > 0 || error) && (
        <DashboardMetricGrid columns={error ? 2 : 3}>
          {error ? (
            <DashboardMetricItem
              label={t("common.error")}
              value={error}
              valueClassName="text-sm text-destructive font-normal truncate"
              icon={<AlertCircle className="h-3 w-3 text-destructive" />}
              className="col-span-2 border-destructive/30"
            />
          ) : (
            <>
              <DashboardMetricItem
                label={t("settings.pendingChanges")}
                value={totalPendingChanges}
                valueClassName={hasChanges ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}
                icon={<AlertCircle className="h-3 w-3" />}
              />
              <DashboardMetricItem
                label={t("settings.conflicts")}
                value={draftConflictKeys.length}
                valueClassName={draftConflictKeys.length > 0 ? "text-orange-600 dark:text-orange-400" : "text-muted-foreground"}
                icon={<AlertCircle className="h-3 w-3" />}
              />
              {draftConflictKeys.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-center"
                  onClick={openConflictDialog}
                >
                  {t("settings.conflictResolveButton", {
                    count: draftConflictKeys.length,
                  })}
                </Button>
              )}
              <DashboardMetricItem
                label={t("settings.failedSaves")}
                value={failedSaveKeys.length}
                valueClassName={failedSaveKeys.length > 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}
                icon={<AlertCircle className="h-3 w-3" />}
              />
            </>
          )}
        </DashboardMetricGrid>
      )}

      {!initialLoadComplete ? (
        <SettingsSkeleton loadingLabel={t("settings.loading")} />
      ) : (
        <div className="flex flex-col gap-6 lg:flex-row">
          {/* Sidebar Navigation - Hidden on mobile */}
          <aside className="hidden w-56 shrink-0 lg:block">
            <SettingsNav
              activeSection={activeSection}
              onSectionClick={(section) => {
                window.setTimeout(() => scrollToSection(section), 50);
              }}
              matchingSections={search.matchingSections}
              isSearching={search.isSearching}
              collapsedSections={collapsedSections}
              sectionHasChanges={sectionHasDraftState}
              t={t}
            />
          </aside>

          {/* Main Content */}
          <div className="min-w-0 flex-1 flex flex-col gap-6">
            {/* Search & Mobile Navigation */}
            <div className="flex flex-col gap-3">
              <div className="lg:hidden">
                <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
                  <SheetTrigger asChild>
                    <Button type="button" variant="outline" size="sm">
                      <PanelLeft className="mr-2 h-4 w-4" />
                      {t("settings.nav.title")}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[320px] p-0">
                    <SheetHeader className="border-b px-4 py-3">
                      <SheetTitle>{t("settings.nav.title")}</SheetTitle>
                    </SheetHeader>
                    <div className="px-3 py-3">
                      <SettingsNav
                        activeSection={activeSection}
                        onSectionClick={handleMobileSectionSelect}
                        matchingSections={search.matchingSections}
                        isSearching={search.isSearching}
                        collapsedSections={collapsedSections}
                        sectionHasChanges={sectionHasDraftState}
                        t={t}
                        className="top-0"
                      />
                    </div>
                  </SheetContent>
                </Sheet>
              </div>

              <SettingsSearch
                search={search}
                onNavigateToSetting={handleNavigateToSetting}
                inputRef={searchInputRef}
                t={t}
              />
            </div>

            {/*
              Phase 2: Tabs removed; nav supplies group headers.
              Phase 5: at >= 1920px the section list switches to a 2-column CSS
              columns layout. We disable the 2-column layout while a search is
              active so cmdk results don't jump between columns as the user
              navigates.
            */}
            <div
              className={cn(
                "flex flex-col gap-6",
                !search.isSearching
                  && "min-[1920px]:block min-[1920px]:columns-2 min-[1920px]:gap-x-6 min-[1920px]:[&>*]:mb-6 min-[1920px]:[&>*]:break-inside-avoid",
              )}
            >
              {(() => {
                const chrome: SectionChromeProps = {
                  collapsedSections,
                  sectionHasDraftState,
                  handleSectionOpenChange,
                  handleResetSection,
                  t,
                };
                // Extra props consumed by registry-driven sections: baseline
                // for modified dots, runtime defaults, per-row reset and
                // see-also navigation.
                const registryProps = {
                  originalConfig,
                  defaults: settingsDefaults,
                  onResetToDefault: handleResetSettingToDefault,
                  onNavigateRelated: handleNavigateRelated,
                };
                return (
                  <>
                    {/* Core */}
                    <GeneralSection {...chrome} {...registryProps} localConfig={localConfig} validationErrors={validationErrors} onChange={handleChange} />
                    <NetworkSection {...chrome} {...registryProps} localConfig={localConfig} validationErrors={validationErrors} onChange={handleChange} />
                    <SecuritySection {...chrome} {...registryProps} localConfig={localConfig} validationErrors={validationErrors} onChange={handleChange} />
                    <MirrorsSection {...chrome} {...registryProps} localConfig={localConfig} validationErrors={validationErrors} onChange={handleChange} />

                    {/* Interface */}
                    {/* Appearance is forced to span both columns at wide breakpoints
                        because the workbench + preset chips would look broken if split. */}
                    <div className="min-[1920px]:[column-span:all]">
                    <AppearanceSection
                      {...chrome}
                      presets={presets}
                      activePresetId={activePresetId}
                      hasAppearanceChanges={hasAppearancePresetDivergence}
                      onSelectPreset={setActivePresetId}
                      onApplyPreset={handleApplyAppearancePreset}
                      onSavePreset={handleSaveAppearancePreset}
                      onRenamePreset={handleRenameAppearancePreset}
                      onDeletePreset={handleDeleteAppearancePreset}
                      onResetAppearance={() => handleResetSection("appearance")}
                      theme={theme}
                      setTheme={handleThemeChange}
                      locale={locale}
                      setLocale={handleLocaleChange}
                      accentColor={accentColor}
                      setAccentColor={handleAccentColorChange}
                      chartColorTheme={chartColorTheme}
                      setChartColorTheme={handleChartColorThemeChange}
                      interfaceRadius={interfaceRadius}
                      setInterfaceRadius={handleInterfaceRadiusChange}
                      interfaceDensity={interfaceDensity}
                      setInterfaceDensity={handleInterfaceDensityChange}
                      reducedMotion={reducedMotion}
                      setReducedMotion={handleReducedMotionChange}
                      windowEffect={windowEffect}
                      setWindowEffect={handleWindowEffectChange}
                      windowEffectRuntime={windowEffectRuntime}
                      primarySidebarOrder={sidebarOrder.primary}
                      secondarySidebarOrder={sidebarOrder.secondary}
                      onMovePrimary={handleMovePrimarySidebarItem}
                      onMoveSecondary={handleMoveSecondarySidebarItem}
                      onResetSidebarOrder={handleResetSidebarOrder}
                    />
                    </div>
                    <ShortcutsSection {...chrome} {...registryProps} localConfig={localConfig} validationErrors={validationErrors} onChange={handleChange} />

                    {/* Platform */}
                    <UpdatesSection {...chrome} appSettings={appSettings} onAppSettingsChange={handleAppSettingsChange} />
                    <TraySection {...chrome} appSettings={appSettings} onAppSettingsChange={handleAppSettingsChange} />
                    <EnvVarSection {...chrome} appSettings={appSettings} onAppSettingsChange={handleAppSettingsChange} />
                    <PathsSection {...chrome} localConfig={localConfig} validationErrors={validationErrors} onChange={handleChange} />
                    <StartupSection {...chrome} {...registryProps} localConfig={localConfig} validationErrors={validationErrors} onChange={handleChange} />

                    {/* Advanced */}
                    <ProviderDeepLinkSection {...chrome} savedConfig={originalConfig} />
                    <BackupSection {...chrome} {...registryProps} localConfig={localConfig} validationErrors={validationErrors} onChange={handleChange} />
                    <OnboardingSection {...chrome} />
                    <SystemInfoDeepLinkSection {...chrome} loading={loading} platformInfo={platformInfo} cogniaDir={cogniaDir} />
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
      <SettingsActionBar
        hasChanges={hasChanges}
        totalPendingChanges={totalPendingChanges}
        conflictCount={draftConflictKeys.length}
        failedSaveCount={failedSaveKeys.length}
        saving={saving}
        canSave={canSave}
        canDiscard={hasChanges && !saving}
        onSave={() => void handleSave(false)}
        onDiscard={handleDiscardChanges}
        t={t}
      />
      <SettingsShortcutsHelpDialog
        open={shortcutsHelpOpen}
        onOpenChange={setShortcutsHelpOpen}
        t={t}
      />
      <SettingsConflictDialog
        open={conflictDialogOpen && settingsConflict.hasConflicts}
        conflicts={settingsConflict.conflicts}
        onResolveOne={settingsConflict.resolveOne}
        onResolveAll={settingsConflict.resolveAll}
        onClose={closeConflictDialog}
        t={t}
      />
    </main>
  );
}

