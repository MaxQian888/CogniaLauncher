import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { TrackedProject, ProjectTrustInfo } from '@/types/projects';
import type {
  HookInstallStatus,
  ManifestCheckReport,
  ManifestDocument,
} from '@/lib/tauri';

interface ProjectState {
  // --- Persisted ---
  trackedProjects: TrackedProject[];
  activeProjectPath: string | null;
  shellIntegrationDismissed: boolean;

  // --- Ephemeral (excluded from persistence) ---
  driftByPath: Record<string, ManifestCheckReport>;
  manifestByPath: Record<string, ManifestDocument>;
  trustByPath: Record<string, ProjectTrustInfo>;
  shellStatus: HookInstallStatus[] | null;
  loading: boolean;
  refreshingPaths: Record<string, boolean>;
  error: string | null;

  // --- Registry actions ---
  setTrackedProjects: (projects: TrackedProject[]) => void;
  upsertProject: (project: TrackedProject) => void;
  removeProject: (path: string) => void;
  setActiveProjectPath: (path: string | null) => void;

  // --- Ephemeral setters ---
  setDrift: (path: string, report: ManifestCheckReport) => void;
  setManifest: (path: string, manifest: ManifestDocument) => void;
  setTrust: (path: string, info: ProjectTrustInfo) => void;
  setShellStatus: (status: HookInstallStatus[] | null) => void;
  setShellIntegrationDismissed: (dismissed: boolean) => void;
  setLoading: (loading: boolean) => void;
  setRefreshing: (path: string, refreshing: boolean) => void;
  setError: (error: string | null) => void;
}

export const useProjectStore = create<ProjectState>()(
  persist(
    (set) => ({
      trackedProjects: [],
      activeProjectPath: null,
      shellIntegrationDismissed: false,

      driftByPath: {},
      manifestByPath: {},
      trustByPath: {},
      shellStatus: null,
      loading: false,
      refreshingPaths: {},
      error: null,

      setTrackedProjects: (trackedProjects) => set({ trackedProjects }),

      upsertProject: (project) =>
        set((state) => {
          const exists = state.trackedProjects.some(
            (p) => p.path === project.path,
          );
          return {
            trackedProjects: exists
              ? state.trackedProjects.map((p) =>
                  p.path === project.path ? project : p,
                )
              : [...state.trackedProjects, project],
          };
        }),

      removeProject: (path) =>
        set((state) => {
          const nextDrift = { ...state.driftByPath };
          const nextManifest = { ...state.manifestByPath };
          const nextTrust = { ...state.trustByPath };
          const nextRefreshing = { ...state.refreshingPaths };
          delete nextDrift[path];
          delete nextManifest[path];
          delete nextTrust[path];
          delete nextRefreshing[path];
          return {
            trackedProjects: state.trackedProjects.filter(
              (p) => p.path !== path,
            ),
            activeProjectPath:
              state.activeProjectPath === path ? null : state.activeProjectPath,
            driftByPath: nextDrift,
            manifestByPath: nextManifest,
            trustByPath: nextTrust,
            refreshingPaths: nextRefreshing,
          };
        }),

      setActiveProjectPath: (activeProjectPath) => set({ activeProjectPath }),

      setDrift: (path, report) =>
        set((state) => ({
          driftByPath: { ...state.driftByPath, [path]: report },
        })),

      setManifest: (path, manifest) =>
        set((state) => ({
          manifestByPath: { ...state.manifestByPath, [path]: manifest },
        })),

      setTrust: (path, info) =>
        set((state) => ({
          trustByPath: { ...state.trustByPath, [path]: info },
        })),

      setShellStatus: (shellStatus) => set({ shellStatus }),

      setShellIntegrationDismissed: (shellIntegrationDismissed) =>
        set({ shellIntegrationDismissed }),

      setLoading: (loading) => set({ loading }),

      setRefreshing: (path, refreshing) =>
        set((state) => {
          const nextRefreshing = { ...state.refreshingPaths };
          if (refreshing) {
            nextRefreshing[path] = true;
          } else {
            delete nextRefreshing[path];
          }
          return { refreshingPaths: nextRefreshing };
        }),

      setError: (error) => set({ error }),
    }),
    {
      name: 'cognia-project-registry',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Only the registry + active selection + dismissal survive reloads;
      // drift/manifest/shell status are recomputed from the backend on mount.
      partialize: (state) => ({
        trackedProjects: state.trackedProjects,
        activeProjectPath: state.activeProjectPath,
        shellIntegrationDismissed: state.shellIntegrationDismissed,
      }),
    },
  ),
);
