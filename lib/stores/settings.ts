import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  CacheInfo,
  CacheSettings,
  CacheVerificationResult,
  PlatformInfo,
} from '../tauri';
import {
  DEFAULT_SIDEBAR_ITEM_ORDER,
  normalizeSidebarItemOrder,
} from '@/lib/sidebar/order';
import type { AppSettings, UpdateSourceMode } from '@/types/settings';

// Canonical definitions live in types/settings.ts; re-exported here so the
// many existing `from "@/lib/stores/settings"` imports keep working.
export type { AppSettings, UpdateSourceMode } from '@/types/settings';

interface SettingsState {
  config: Record<string, string>;
  cacheInfo: CacheInfo | null;
  cacheSettings: CacheSettings | null;
  cacheVerification: CacheVerificationResult | null;
  platformInfo: PlatformInfo | null;
  cogniaDir: string | null;
  loading: boolean;
  error: string | null;
  appSettings: AppSettings;

  setConfig: (config: Record<string, string>) => void;
  updateConfig: (key: string, value: string) => void;
  setCacheInfo: (info: CacheInfo | null) => void;
  setCacheSettings: (settings: CacheSettings | null) => void;
  setCacheVerification: (result: CacheVerificationResult | null) => void;
  setPlatformInfo: (info: PlatformInfo) => void;
  setCogniaDir: (dir: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setAppSettings: (settings: Partial<AppSettings>) => void;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  checkUpdatesOnStart: true,
  autoInstallUpdates: false,
  notifyOnUpdates: true,
  updateSourceMode: 'official',
  updateCustomEndpoints: [],
  updateFallbackToOfficial: true,
  scheduledPackageChecks: false,
  packageCheckIntervalMinutes: 60,
  notifyPackageUpdates: true,
  minimizeToTray: true,
  startMinimized: false,
  autostart: false,
  trayClickBehavior: 'toggle_window',
  showNotifications: true,
  trayNotificationLevel: 'all',
  envvarDefaultScope: 'all',
  envvarAutoSnapshot: false,
  envvarMaskSensitive: true,
  autoInstallMissing: false,
  sidebarItemOrder: [...DEFAULT_SIDEBAR_ITEM_ORDER],
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      config: {},
      cacheInfo: null,
      cacheSettings: null,
      cacheVerification: null,
      platformInfo: null,
      cogniaDir: null,
      loading: false,
      error: null,
      appSettings: DEFAULT_APP_SETTINGS,

      setConfig: (config) => set({ config }),
      updateConfig: (key, value) => set((state) => ({
        config: { ...state.config, [key]: value },
      })),
      setCacheInfo: (cacheInfo) => set({ cacheInfo }),
      setCacheSettings: (cacheSettings) => set({ cacheSettings }),
      setCacheVerification: (cacheVerification) => set({ cacheVerification }),
      setPlatformInfo: (platformInfo) => set({ platformInfo }),
      setCogniaDir: (cogniaDir) => set({ cogniaDir }),
      setLoading: (loading) => set({ loading }),
      setError: (error) => set({ error }),
      setAppSettings: (settings) => set((state) => ({
        appSettings: { ...state.appSettings, ...settings },
      })),
    }),
    {
      name: 'cognia-settings',
      storage: createJSONStorage(() => localStorage),
      version: 6,
      migrate: (persistedState, version) => {
        const state = (persistedState ?? {}) as Partial<SettingsState> & {
          appSettings?: Partial<AppSettings>;
        };

        const appSettings: Partial<AppSettings> = state.appSettings ?? {};
        const rawSidebarItemOrder = (appSettings as Record<string, unknown>)
          .sidebarItemOrder;
        const rawUpdateCustomEndpoints = (appSettings as Record<string, unknown>)
          .updateCustomEndpoints;

        const parseUpdateSourceMode = (
          value: unknown,
          fallback: UpdateSourceMode,
        ): UpdateSourceMode => {
          if (value === 'official' || value === 'mirror' || value === 'custom') {
            return value;
          }
          return fallback;
        };

        const parseUpdateCustomEndpoints = (value: unknown): string[] => {
          if (Array.isArray(value)) {
            return value
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.trim())
              .filter((item) => item.length > 0);
          }

          if (typeof value === 'string') {
            const trimmed = value.trim();
            if (!trimmed) return [];
            return trimmed
              .replace(/\r/g, '')
              .replace(/\n/g, ',')
              .split(',')
              .map((item) => item.trim())
              .filter((item) => item.length > 0);
          }

          return [];
        };

        // Keep backward compatibility with older persisted payloads.
        // New keys always fall back to defaults.
        const migrated: AppSettings = {
          checkUpdatesOnStart:
            appSettings.checkUpdatesOnStart ?? DEFAULT_APP_SETTINGS.checkUpdatesOnStart,
          autoInstallUpdates:
            appSettings.autoInstallUpdates ?? DEFAULT_APP_SETTINGS.autoInstallUpdates,
          notifyOnUpdates:
            appSettings.notifyOnUpdates ?? DEFAULT_APP_SETTINGS.notifyOnUpdates,
          updateSourceMode: parseUpdateSourceMode(
            appSettings.updateSourceMode,
            DEFAULT_APP_SETTINGS.updateSourceMode,
          ),
          updateCustomEndpoints: parseUpdateCustomEndpoints(rawUpdateCustomEndpoints),
          updateFallbackToOfficial:
            appSettings.updateFallbackToOfficial
            ?? DEFAULT_APP_SETTINGS.updateFallbackToOfficial,
          scheduledPackageChecks:
            appSettings.scheduledPackageChecks
            ?? DEFAULT_APP_SETTINGS.scheduledPackageChecks,
          packageCheckIntervalMinutes:
            typeof appSettings.packageCheckIntervalMinutes === 'number'
            && Number.isFinite(appSettings.packageCheckIntervalMinutes)
              ? Math.min(Math.max(appSettings.packageCheckIntervalMinutes, 15), 1440)
              : DEFAULT_APP_SETTINGS.packageCheckIntervalMinutes,
          notifyPackageUpdates:
            appSettings.notifyPackageUpdates
            ?? DEFAULT_APP_SETTINGS.notifyPackageUpdates,
          minimizeToTray:
            appSettings.minimizeToTray ?? DEFAULT_APP_SETTINGS.minimizeToTray,
          startMinimized:
            appSettings.startMinimized ?? DEFAULT_APP_SETTINGS.startMinimized,
          autostart: appSettings.autostart ?? DEFAULT_APP_SETTINGS.autostart,
          trayClickBehavior:
            appSettings.trayClickBehavior ?? DEFAULT_APP_SETTINGS.trayClickBehavior,
          showNotifications:
            appSettings.showNotifications ?? DEFAULT_APP_SETTINGS.showNotifications,
          trayNotificationLevel:
            appSettings.trayNotificationLevel ?? DEFAULT_APP_SETTINGS.trayNotificationLevel,
          envvarDefaultScope:
            appSettings.envvarDefaultScope === 'process'
            || appSettings.envvarDefaultScope === 'user'
            || appSettings.envvarDefaultScope === 'system'
            || appSettings.envvarDefaultScope === 'all'
              ? appSettings.envvarDefaultScope
              : DEFAULT_APP_SETTINGS.envvarDefaultScope,
          envvarAutoSnapshot:
            appSettings.envvarAutoSnapshot ?? DEFAULT_APP_SETTINGS.envvarAutoSnapshot,
          envvarMaskSensitive:
            appSettings.envvarMaskSensitive ?? DEFAULT_APP_SETTINGS.envvarMaskSensitive,
          autoInstallMissing:
            appSettings.autoInstallMissing ?? DEFAULT_APP_SETTINGS.autoInstallMissing,
          sidebarItemOrder: normalizeSidebarItemOrder(
            Array.isArray(rawSidebarItemOrder)
              ? (rawSidebarItemOrder as string[])
              : DEFAULT_APP_SETTINGS.sidebarItemOrder,
          ),
        };

        if (version < 5) {
          return { ...state, appSettings: migrated } as SettingsState;
        }

        return { ...state, appSettings: migrated } as SettingsState;
      },
      partialize: (state) => ({
        appSettings: state.appSettings,
      }),
    }
  )
);
