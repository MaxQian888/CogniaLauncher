'use client';

import { useCallback } from 'react';
import { toast } from 'sonner';
import * as tauri from '@/lib/tauri';
import { isTauri } from '@/lib/tauri';
import { formatError } from '@/lib/errors';
import { useProjectStore } from '@/lib/stores/project';
import { useProjectPath } from '@/hooks/environments/use-auto-version';
import type { TrackedProject } from '@/types/projects';

/**
 * Tracked-project registry: list / add (folder picker) / remove / refresh /
 * get, plus active-project selection. Selecting an active project also mirrors
 * its path into the environments-page `useProjectPath` so the existing
 * auto-version switching keeps working off a single source of truth.
 */
export function useProjects() {
  const trackedProjects = useProjectStore((s) => s.trackedProjects);
  const activeProjectPath = useProjectStore((s) => s.activeProjectPath);
  const loading = useProjectStore((s) => s.loading);
  const refreshingPaths = useProjectStore((s) => s.refreshingPaths);
  const error = useProjectStore((s) => s.error);

  const setTrackedProjects = useProjectStore((s) => s.setTrackedProjects);
  const upsertProject = useProjectStore((s) => s.upsertProject);
  const removeProjectFromStore = useProjectStore((s) => s.removeProject);
  const setActiveProjectPath = useProjectStore((s) => s.setActiveProjectPath);
  const setLoading = useProjectStore((s) => s.setLoading);
  const setRefreshing = useProjectStore((s) => s.setRefreshing);
  const setError = useProjectStore((s) => s.setError);

  const { setProjectPath } = useProjectPath();

  const list = useCallback(async (): Promise<TrackedProject[]> => {
    if (!isTauri()) return [];
    setLoading(true);
    setError(null);
    try {
      const projects = await tauri.projectList();
      setTrackedProjects(projects);
      return projects;
    } catch (err) {
      const message = formatError(err);
      setError(message);
      toast.error(message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [setError, setLoading, setTrackedProjects]);

  const add = useCallback(async (): Promise<TrackedProject | null> => {
    if (!isTauri()) return null;
    let selected: string | null = null;
    try {
      const dialogModule = await import('@tauri-apps/plugin-dialog').catch(
        () => null,
      );
      if (dialogModule?.open) {
        const result = await dialogModule.open({
          directory: true,
          multiple: false,
        });
        if (result && typeof result === 'string') {
          selected = result;
        }
      }
    } catch {
      // Dialog failed — treat as cancel.
      return null;
    }
    if (!selected) return null;

    try {
      const project = await tauri.projectAdd(selected);
      upsertProject(project);
      return project;
    } catch (err) {
      toast.error(formatError(err));
      return null;
    }
  }, [upsertProject]);

  const remove = useCallback(
    async (path: string): Promise<boolean> => {
      if (!isTauri()) return false;
      try {
        await tauri.projectRemove(path);
        removeProjectFromStore(path);
        return true;
      } catch (err) {
        toast.error(formatError(err));
        return false;
      }
    },
    [removeProjectFromStore],
  );

  const refresh = useCallback(
    async (path: string): Promise<TrackedProject | null> => {
      if (!isTauri()) return null;
      setRefreshing(path, true);
      try {
        const project = await tauri.projectRefresh(path);
        upsertProject(project);
        return project;
      } catch (err) {
        toast.error(formatError(err));
        return null;
      } finally {
        setRefreshing(path, false);
      }
    },
    [setRefreshing, upsertProject],
  );

  const get = useCallback(
    async (path: string): Promise<TrackedProject | null> => {
      if (!isTauri()) return null;
      try {
        const project = await tauri.projectGet(path);
        if (project) upsertProject(project);
        return project;
      } catch (err) {
        toast.error(formatError(err));
        return null;
      }
    },
    [upsertProject],
  );

  /**
   * Set (or clear) the active project. Mirrors the selection into the
   * environments-page project path so auto-switching follows the workspace.
   */
  const setActiveProject = useCallback(
    (path: string | null) => {
      setActiveProjectPath(path);
      setProjectPath(path);
    },
    [setActiveProjectPath, setProjectPath],
  );

  return {
    trackedProjects,
    activeProjectPath,
    loading,
    refreshingPaths,
    error,
    list,
    add,
    remove,
    refresh,
    get,
    setActiveProject,
  };
}
