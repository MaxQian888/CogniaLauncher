'use client';

import { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { EnvironmentCard } from '@/components/environments/environment-card';
import { AddEnvironmentDialog, type AddEnvironmentOptions } from '@/components/environments/add-environment-dialog';
import { InstallationProgressDialog } from '@/components/environments/installation-progress-dialog';
import { VersionBrowserPanel } from '@/components/environments/version-browser-panel';
import { EnvironmentDetailsPanel } from '@/components/environments/environment-details-panel';
import { EnvironmentErrorBoundary, EnvironmentCardErrorBoundary } from '@/components/environments/environment-error-boundary';
import { EmptyState } from '@/components/environments/empty-state';
import { EnvironmentBatchOperations } from '@/components/environments/batch-operations';
import { EnvironmentToolbar } from '@/components/environments/environment-toolbar';
import { EnvUpdatesSummary } from '@/components/environments/env-updates-summary';
import { PinWriteDiffDialog } from '@/components/environments/pin-write-diff-dialog';
import { MigratePackagesDialog } from '@/components/environments/migrate-packages-dialog';
import { CleanupDialog } from '@/components/environments/cleanup-dialog';
import { ProfileManager } from '@/components/environments/profile-manager';
import { HealthCheckPanel } from '@/components/environments/health-check-panel';
import { ProjectPathControl } from '@/components/environments/project-path-control';
import { EnvironmentsKpiStrip } from '@/components/environments/environments-kpi-strip';
import {
  EnvironmentsChipFilter,
  type EnvironmentChipKey,
} from '@/components/environments/environments-chip-filter';
import { PageHeader } from '@/components/layout/page-header';
import { PageLoadingSkeleton } from '@/components/layout/page-loading-skeleton';
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from '@/components/ui/empty';
import { useEnvironmentStore } from '@/lib/stores/environment';
import { useEnvironments } from '@/hooks/environments/use-environments';
import { useVersionUpgrade } from '@/hooks/environments/use-version-upgrade';
import { useAutoVersionSwitch, useProjectPath } from '@/hooks/environments/use-auto-version';
import { useEnvironmentDetection } from '@/hooks/environments/use-environment-detection';
import { useEnvironmentWorkflow } from '@/hooks/environments/use-environment-workflow';
import { useLocale } from '@/components/providers/locale-provider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, Plus, Bookmark, Monitor } from 'lucide-react';
import { isTauri } from '@/lib/tauri';

export default function EnvironmentsPage() {
  const isDesktop = isTauri();
  const {
    environments,
    detectedVersions,
    availableProviders,
    loading,
    error,
    fetchEnvironments,
    installVersion,
    uninstallVersion,
    setGlobalVersion,
    setLocalVersion,
    detectVersions,
    loadEnvSettings,
    saveEnvSettings,
    fetchProviders,
    openAddDialog,
    checkAllEnvUpdates,
    checkOutdated,
    refreshSessionPins,
    cleanupVersions,
  } = useEnvironments();
  
  const {
    versionBrowserOpen,
    versionBrowserEnvType,
    closeVersionBrowser,
    detailsPanelOpen,
    detailsPanelEnvType,
    closeDetailsPanel,
    selectedVersions,
    clearVersionSelection,
    searchQuery,
    statusFilter,
    sortBy,
    viewMode,
    setSearchQuery,
    setStatusFilter,
    setSortBy,
    setViewMode,
    clearFilters,
    updateCheckResults,
    getSelectedProvider: getSelectedProviderFromStore,
    setSelectedProvider,
    setWorkflowAction,
  } = useEnvironmentStore();
  const { syncWorkflowContext } = useEnvironmentWorkflow();
  const { t } = useLocale();
  const searchParams = useSearchParams();
  const [profileManagerOpen, setProfileManagerOpen] = useState(false);
  const [chipFilter, setChipFilter] = useState<EnvironmentChipKey>('all');
  const initialTab = (() => {
    const raw = searchParams.get('tab');
    return raw === 'installed' || raw === 'updates' || raw === 'all'
      ? raw
      : 'installed';
  })();
  const [activeTab, setActiveTab] = useState<'installed' | 'updates' | 'all'>(initialTab);
  const { getProjectDetectedForEnv } = useEnvironmentDetection({
    detectedVersions,
    availableProviders,
  });

  // Project path and auto version switch
  const { projectPath } = useProjectPath();
  useAutoVersionSwitch({ projectPath, enabled: isDesktop });

  // Track initialization to prevent duplicate fetches on re-renders
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!isDesktop || initializedRef.current) return;
    initializedRef.current = true;
    fetchEnvironments();
    fetchProviders();
    detectVersions(projectPath || '.');
    void refreshSessionPins();
  }, [fetchEnvironments, fetchProviders, detectVersions, projectPath, isDesktop, refreshSessionPins]);

  // Pin-aware outdated reports (persisted; refreshed alongside update checks)
  const outdatedReports = useEnvironmentStore((s) => s.outdatedReports);
  const handleCheckAllUpdates = useCallback(async () => {
    const [results] = await Promise.all([
      checkAllEnvUpdates(),
      checkOutdated(projectPath || '.'),
    ]);
    return results;
  }, [checkAllEnvUpdates, checkOutdated, projectPath]);

  // Interactive upgrade orchestration (install -> pin -> migrate -> cleanup)
  const upgrade = useVersionUpgrade({
    installVersion,
    setGlobalVersion,
    onCompleted: async () => {
      await Promise.all([
        fetchEnvironments(),
        checkOutdated(projectPath || '.'),
      ]);
    },
  });

  const getEnvByType = (envType: string | null) => {
    if (!envType) return null;
    const selectedProvider = getSelectedProviderFromStore(envType, envType);
    return (
      environments.find((e) => (
        e.env_type === envType && e.provider_id === selectedProvider
      ))
      || environments.find((e) => e.env_type === envType)
      || null
    );
  };

  const getEnvironmentIdentityKey = useCallback((
    env: (typeof environments)[number],
  ) => `${env.env_type}:${env.provider_id || env.provider || 'unknown'}`, []);

  const getEnvKey = useCallback((envType: string) => {
    const provider = availableProviders.find((item) => item.id === envType);
    return provider?.env_type ?? envType;
  }, [availableProviders]);

  const getProvidersForEnv = useCallback((envType: string) => {
    const envKey = getEnvKey(envType);
    return availableProviders
      .filter(p => p.env_type === envKey)
      .map(p => ({ id: p.id, name: p.display_name }));
  }, [availableProviders, getEnvKey]);

  const getSelectedProvider = useCallback((envType: string) => {
    return getSelectedProviderFromStore(envType, envType);
  }, [getSelectedProviderFromStore]);

  const focusWorkflow = useCallback((
    envType: string,
    providerId?: string | null,
  ) => {
    syncWorkflowContext(getEnvKey(envType), {
      origin: 'overview',
      returnHref: '/environments',
      projectPath: projectPath || null,
      providerId: providerId ?? getSelectedProviderFromStore(envType, envType),
    });
  }, [getEnvKey, getSelectedProviderFromStore, projectPath, syncWorkflowContext]);

  const handleProviderChange = useCallback((envType: string, providerId: string) => {
    setSelectedProvider(envType, providerId);
    focusWorkflow(envType, providerId);
  }, [focusWorkflow, setSelectedProvider]);

  const currentBrowserEnv = getEnvByType(versionBrowserEnvType);
  const currentDetailsEnv = getEnvByType(detailsPanelEnvType);

  const handleRefresh = useCallback(async () => {
    const currentEnvType = currentDetailsEnv?.env_type ?? versionBrowserEnvType ?? detailsPanelEnvType;
    if (currentEnvType) {
      focusWorkflow(currentEnvType, getSelectedProvider(currentEnvType));
      setWorkflowAction({
        envType: getEnvKey(currentEnvType),
        action: 'refresh',
        status: 'running',
        providerId: getSelectedProvider(currentEnvType),
        projectPath: projectPath || null,
        updatedAt: Date.now(),
      });
    }
    await fetchEnvironments(true);
    await detectVersions(projectPath || '.', { force: true });
    if (currentEnvType) {
      setWorkflowAction({
        envType: getEnvKey(currentEnvType),
        action: 'refresh',
        status: 'success',
        providerId: getSelectedProvider(currentEnvType),
        projectPath: projectPath || null,
        updatedAt: Date.now(),
      });
    }
  }, [
    currentDetailsEnv?.env_type,
    detailsPanelEnvType,
    detectVersions,
    fetchEnvironments,
    focusWorkflow,
    getEnvKey,
    getSelectedProvider,
    projectPath,
    setWorkflowAction,
    versionBrowserEnvType,
  ]);

  // Detected env_type set for chip filtering
  const detectedEnvTypes = useMemo(
    () => new Set(detectedVersions.map((d) => d.env_type)),
    [detectedVersions],
  );

  // Chip filter predicate — kept separate so KPI counts can reuse it
  const envMatchesChip = useCallback(
    (env: typeof environments[number], chip: EnvironmentChipKey) => {
      switch (chip) {
        case 'installed':
          return env.installed_versions.length > 0;
        case 'notInstalled':
          return env.installed_versions.length === 0;
        case 'hasUpdates':
          return Boolean(updateCheckResults[env.env_type]?.isOutdated);
        case 'projectDetected':
          return detectedEnvTypes.has(env.env_type);
        case 'all':
        default:
          return true;
      }
    },
    [detectedEnvTypes, updateCheckResults],
  );

  // Tab predicate — coarse grouping above chip filter
  const envMatchesTab = useCallback(
    (env: typeof environments[number], tab: 'installed' | 'updates' | 'all') => {
      switch (tab) {
        case 'installed':
          return env.installed_versions.length > 0;
        case 'updates':
          return Boolean(updateCheckResults[env.env_type]?.isOutdated);
        case 'all':
        default:
          return true;
      }
    },
    [updateCheckResults],
  );

  // Filter and sort environments
  const filteredEnvironments = useMemo(() => {
    return environments
      .filter((env) => {
        // Tab filter (coarse)
        if (!envMatchesTab(env, activeTab)) return false;
        // Status filter (toolbar)
        if (statusFilter === 'available' && !env.available) return false;
        if (statusFilter === 'unavailable' && env.available) return false;
        // Chip filter
        if (!envMatchesChip(env, chipFilter)) return false;
        // Search filter
        if (searchQuery) {
          const query = searchQuery.toLowerCase();
          const matchesType = env.env_type.toLowerCase().includes(query);
          const matchesProvider = env.provider.toLowerCase().includes(query);
          if (!matchesType && !matchesProvider) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'installed_count':
            return b.installed_versions.length - a.installed_versions.length;
          case 'provider':
            return a.provider.localeCompare(b.provider);
          case 'name':
          default:
            return a.env_type.localeCompare(b.env_type);
        }
      });
  }, [environments, searchQuery, statusFilter, sortBy, chipFilter, envMatchesChip, activeTab, envMatchesTab]);

  // Counts per Tab (independent of chip/search/status)
  const tabCounts = useMemo(() => ({
    installed: environments.filter((e) => envMatchesTab(e, 'installed')).length,
    updates: environments.filter((e) => envMatchesTab(e, 'updates')).length,
    all: environments.length,
  }), [environments, envMatchesTab]);

  // Counts per chip (independent of currently active chip)
  const chipCounts = useMemo(() => ({
    installed: environments.filter((e) => envMatchesChip(e, 'installed')).length,
    notInstalled: environments.filter((e) => envMatchesChip(e, 'notInstalled')).length,
    hasUpdates: environments.filter((e) => envMatchesChip(e, 'hasUpdates')).length,
    projectDetected: environments.filter((e) => envMatchesChip(e, 'projectDetected')).length,
  }), [environments, envMatchesChip]);

  const handleAddEnvironment = useCallback(async (language: string, provider: string, version: string, options: AddEnvironmentOptions) => {
    focusWorkflow(language, provider);
    await installVersion(provider, version, provider);

    // Persist auto-switch preference through the backend-backed settings path
    // so detection behavior and UI stay consistent across restarts.
    try {
      const logicalEnvType = language.trim().toLowerCase();
      const currentSettings = await loadEnvSettings(logicalEnvType)
        ?? useEnvironmentStore.getState().getEnvSettings(logicalEnvType);

      await saveEnvSettings(logicalEnvType, {
        ...currentSettings,
        autoSwitch: options.autoSwitch,
      });
    } catch {
      // Settings persistence should not block installation success flow
    }

    // Set as default/global version after successful installation
    if (options.setAsDefault) {
      try {
        // Resolve the version if it's an alias (lts, latest)
        const resolvedVersion = version.trim().toLowerCase();
        const isAlias = ['latest', 'newest', 'current', 'lts', 'stable'].includes(resolvedVersion);
        if (!isAlias) {
          await setGlobalVersion(provider, version);
        }
        // For aliases, the install already resolved the version, 
        // and the backend may have set it as default during install
      } catch {
        // Setting as default is best-effort, don't fail the whole operation
      }
    }

    await detectVersions(projectPath || '.', { force: true });
  }, [
    focusWorkflow,
    detectVersions,
    installVersion,
    loadEnvSettings,
    projectPath,
    saveEnvSettings,
    setGlobalVersion,
  ]);

  // Memoized handlers to prevent unnecessary re-renders
  const handleInstallVersion = useCallback(async (envType: string, version: string, providerId?: string) => {
    focusWorkflow(envType, providerId ?? getSelectedProvider(envType));
    const targetEnvType = providerId ?? envType;
    await installVersion(targetEnvType, version, providerId);
  }, [focusWorkflow, getSelectedProvider, installVersion]);

  const handleUninstallVersion = useCallback(async (envType: string, version: string) => {
    const providerId = getSelectedProvider(envType);
    focusWorkflow(envType, providerId);
    await uninstallVersion(envType, version, providerId);
  }, [focusWorkflow, getSelectedProvider, uninstallVersion]);

  const handleSetGlobalVersion = useCallback(async (envType: string, version: string) => {
    const providerId = getSelectedProvider(envType);
    focusWorkflow(envType, providerId);
    await setGlobalVersion(envType, version, providerId);
  }, [focusWorkflow, getSelectedProvider, setGlobalVersion]);

  const handleSetLocalVersion = useCallback(async (envType: string, version: string, projectPath: string) => {
    const providerId = getSelectedProvider(envType);
    focusWorkflow(envType, providerId);
    await setLocalVersion(envType, version, projectPath, providerId);
  }, [focusWorkflow, getSelectedProvider, setLocalVersion]);

  const handleBatchInstall = useCallback(async (versions: { envType: string; version: string }[]) => {
    for (const v of versions) {
      await installVersion(v.envType, v.version);
    }
  }, [installVersion]);

  const handleBatchUninstall = useCallback(async (versions: { envType: string; version: string }[]) => {
    for (const v of versions) {
      await uninstallVersion(v.envType, v.version);
    }
  }, [uninstallVersion]);

  if (!isDesktop) {
    return (
      <div className="p-4 md:p-6">
        <PageHeader
          title={t('environments.title')}
          description={t('environments.description')}
        />
        <Empty className="border-none py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Monitor />
            </EmptyMedia>
            <EmptyTitle>{t('environments.desktopOnly')}</EmptyTitle>
            <EmptyDescription>{t('environments.desktopOnlyDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  // First-load skeleton: data not yet hydrated.
  if (loading && environments.length === 0) {
    return <PageLoadingSkeleton variant="tabs" />;
  }

  return (
    <EnvironmentErrorBoundary
      fallbackTitle={t('environments.errorBoundary.title')}
      fallbackDescription={t('environments.errorBoundary.description')}
      retryLabel={t('environments.errorBoundary.tryAgain')}
    >
      <div className="p-4 md:p-6 space-y-6">
        <PageHeader
          title={t('environments.title')}
          description={t('environments.description')}
          actions={(
            <div className="flex items-center gap-2">
              <ProjectPathControl />
              <Button variant="outline" size="sm" onClick={() => setProfileManagerOpen(true)} className="gap-2">
                <Bookmark className="h-4 w-4" />
                {t('environments.profiles.title')}
              </Button>
              <Button size="sm" onClick={openAddDialog} className="gap-2">
                <Plus className="h-4 w-4" />
                {t('environments.addEnvironment')}
              </Button>
            </div>
          )}
        />

        <EnvironmentsKpiStrip
          environments={environments}
          detectedVersions={detectedVersions}
          updateCheckResults={updateCheckResults}
          onJumpAll={() => setChipFilter('all')}
          onJumpInstalled={() => setChipFilter('installed')}
          onJumpUpdates={() => setChipFilter('hasUpdates')}
          onJumpDetected={() => setChipFilter('projectDetected')}
        />

        <EnvironmentsChipFilter
          value={chipFilter}
          onChange={setChipFilter}
          counts={chipCounts}
        />

        <div data-hint="env-version-switcher">
        <EnvironmentToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onRefresh={handleRefresh}
          onCheckAllUpdates={checkAllEnvUpdates}
          onClearFilters={clearFilters}
          isLoading={loading}
          totalCount={environments.length}
          filteredCount={filteredEnvironments.length}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          t={t}
        />
        </div>

        <EnvUpdatesSummary
          results={updateCheckResults}
          loading={loading}
          onCheckAll={handleCheckAllUpdates}
          onUpgrade={(envType: string, version: string, providerId?: string) => handleInstallVersion(envType, version, providerId)}
          outdatedReports={Object.values(outdatedReports)}
          onUpgradeReport={upgrade.startUpgrade}
          onPreviewReport={upgrade.previewPin}
          upgradeBusy={upgrade.busy}
          t={t}
        />

        {/* Pin write-back diff preview */}
        <PinWriteDiffDialog
          open={upgrade.diffOpen}
          onOpenChange={upgrade.closePreview}
          diff={upgrade.pendingDiff}
          onConfirm={upgrade.confirmPreview}
          confirming={upgrade.busy}
          t={t}
        />

        {/* Post-upgrade follow-ups: package migration + old version cleanup */}
        {upgrade.current && upgrade.current.report.currentResolved && (
          <MigratePackagesDialog
            envType={upgrade.current.report.envType}
            fromVersion={upgrade.current.report.currentResolved}
            toVersion={upgrade.current.toVersion}
            open={upgrade.migrateOpen}
            onOpenChange={(open) => {
              if (!open) upgrade.completeMigrate(true);
            }}
            t={t}
          />
        )}
        {upgrade.current && (
          <CleanupDialog
            envType={upgrade.current.report.envType}
            installedVersions={
              getEnvByType(upgrade.current.report.envType)?.installed_versions ?? []
            }
            currentVersion={upgrade.current.toVersion}
            open={upgrade.cleanupOpen}
            onOpenChange={(open) => {
              if (!open) void upgrade.completeCleanup();
            }}
            onCleanup={(versions) => cleanupVersions(upgrade.current!.report.envType, versions)}
            t={t}
          />
        )}

        <HealthCheckPanel />

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
        <TabsList>
          <TabsTrigger value="installed" data-testid="env-tab-installed">
            {t('environments.listTabs.installed')}
            <span className="ml-1.5 text-xs opacity-70 tabular-nums">{tabCounts.installed}</span>
          </TabsTrigger>
          <TabsTrigger value="updates" data-testid="env-tab-updates">
            {t('environments.listTabs.updates')}
            <span className="ml-1.5 text-xs opacity-70 tabular-nums">{tabCounts.updates}</span>
          </TabsTrigger>
          <TabsTrigger value="all" data-testid="env-tab-all">
            {t('environments.listTabs.all')}
            <span className="ml-1.5 text-xs opacity-70 tabular-nums">{tabCounts.all}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {filteredEnvironments.length === 0 ? (
        environments.length === 0 ? (
          <EmptyState onAddEnvironment={openAddDialog} t={t} />
        ) : (
          <div className="text-center py-12">
            <p className="text-muted-foreground">{t('environments.noMatchingEnvironments')}</p>
            <Button variant="link" onClick={clearFilters} className="mt-2">
              {t('environments.toolbar.clearAll')}
            </Button>
          </div>
        )
      ) : (
        <div className={viewMode === 'grid' ? 'grid gap-4 grid-cols-1 lg:grid-cols-2' : 'space-y-3'}>
          {filteredEnvironments.map((env) => (
            <EnvironmentCardErrorBoundary
              key={getEnvironmentIdentityKey(env)}
              envType={env.env_type}
              t={t}
            >
                <EnvironmentCard
                  env={env}
                  detectedVersion={getProjectDetectedForEnv(env.env_type, env.provider_id)}
                  onInstall={(version, providerId) => handleInstallVersion(env.env_type, version, providerId)}
                  onUninstall={(version) => handleUninstallVersion(env.env_type, version)}
                onSetGlobal={(version) => handleSetGlobalVersion(env.env_type, version)}
                onSetLocal={(version, projectPath) => handleSetLocalVersion(env.env_type, version, projectPath)}
                loading={loading}
                availableProviders={getProvidersForEnv(env.env_type)}
                onProviderChange={(providerId) => handleProviderChange(env.env_type, providerId)}
                selectedProviderId={getSelectedProvider(env.env_type)}
                projectPath={projectPath}
              />
            </EnvironmentCardErrorBoundary>
          ))}
        </div>
      )}

      {/* Dialogs */}
      <AddEnvironmentDialog onAdd={handleAddEnvironment} />
      <InstallationProgressDialog />

      {/* Batch Operations */}
      <EnvironmentBatchOperations
        selectedVersions={selectedVersions}
        onBatchInstall={handleBatchInstall}
        onBatchUninstall={handleBatchUninstall}
        onClearSelection={clearVersionSelection}
      />

      {/* Profile Manager */}
      <ProfileManager
        open={profileManagerOpen}
        onOpenChange={setProfileManagerOpen}
      />

      {/* Panels */}
      {currentBrowserEnv && (
        <VersionBrowserPanel
          envType={currentBrowserEnv.env_type}
          open={versionBrowserOpen}
          onOpenChange={(open) => !open && closeVersionBrowser()}
          onInstall={(version, providerId) => handleInstallVersion(currentBrowserEnv.env_type, version, providerId)}
          onUninstall={(version) => handleUninstallVersion(currentBrowserEnv.env_type, version)}
          installedVersions={currentBrowserEnv.installed_versions.map((v) => v.version)}
          providerId={getSelectedProvider(currentBrowserEnv.env_type)}
        />
      )}

      {currentDetailsEnv && (
        <EnvironmentDetailsPanel
          env={currentDetailsEnv}
          detectedVersion={getProjectDetectedForEnv(currentDetailsEnv.env_type)}
          open={detailsPanelOpen}
          onOpenChange={(open) => !open && closeDetailsPanel()}
          onSetGlobal={(version) => handleSetGlobalVersion(currentDetailsEnv.env_type, version)}
          onSetLocal={(version, projectPath) => handleSetLocalVersion(currentDetailsEnv.env_type, version, projectPath)}
          onUninstall={(version) => handleUninstallVersion(currentDetailsEnv.env_type, version)}
          onRefresh={async () => {
            await fetchEnvironments(true);
          }}
        />
      )}
      </div>
    </EnvironmentErrorBoundary>
  );
}
