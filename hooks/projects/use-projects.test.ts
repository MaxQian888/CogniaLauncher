import { renderHook, act } from '@testing-library/react';
import { useProjects } from './use-projects';
import { useProjectStore } from '@/lib/stores/project';
import type { TrackedProject } from '@/types/projects';

const mockProjectList = jest.fn();
const mockProjectAdd = jest.fn();
const mockProjectRemove = jest.fn();
const mockProjectRefresh = jest.fn();
const mockProjectGet = jest.fn();
const mockIsTauri = jest.fn(() => true);

jest.mock('@/lib/tauri', () => ({
  isTauri: () => mockIsTauri(),
  projectList: (...args: unknown[]) => mockProjectList(...args),
  projectAdd: (...args: unknown[]) => mockProjectAdd(...args),
  projectRemove: (...args: unknown[]) => mockProjectRemove(...args),
  projectRefresh: (...args: unknown[]) => mockProjectRefresh(...args),
  projectGet: (...args: unknown[]) => mockProjectGet(...args),
}));

jest.mock('sonner', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const mockSetProjectPath = jest.fn();
jest.mock('@/hooks/environments/use-auto-version', () => ({
  useProjectPath: () => ({ setProjectPath: mockSetProjectPath }),
}));

const mockDialogOpen = jest.fn();
jest.mock(
  '@tauri-apps/plugin-dialog',
  () => ({ open: (...args: unknown[]) => mockDialogOpen(...args) }),
  { virtual: true },
);

function makeProject(path: string, name: string): TrackedProject {
  return {
    path,
    name,
    detected: [],
    activeProfile: null,
    lastAppliedLockHash: null,
    hasManifest: false,
    addedAt: '2026-06-08T00:00:00Z',
    lastSeen: '2026-06-08T00:00:00Z',
  };
}

describe('useProjects', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
    useProjectStore.setState({
      trackedProjects: [],
      activeProjectPath: null,
      driftByPath: {},
      manifestByPath: {},
      shellStatus: null,
      loading: false,
      refreshingPaths: {},
      error: null,
    });
  });

  it('lists projects and writes them to the store', async () => {
    const projects = [makeProject('D:/a', 'a')];
    mockProjectList.mockResolvedValue(projects);

    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.list()).toEqual(projects);
    });
    expect(useProjectStore.getState().trackedProjects).toEqual(projects);
    expect(useProjectStore.getState().loading).toBe(false);
  });

  it('list returns empty and never calls backend outside tauri', async () => {
    mockIsTauri.mockReturnValue(false);
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.list()).toEqual([]);
    });
    expect(mockProjectList).not.toHaveBeenCalled();
  });

  it('list surfaces errors into the store', async () => {
    mockProjectList.mockRejectedValue(new Error('network error'));
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      await result.current.list();
    });
    expect(useProjectStore.getState().error).toContain('network error');
  });

  it('add opens the folder picker and upserts the result', async () => {
    mockDialogOpen.mockResolvedValue('D:/picked');
    mockProjectAdd.mockResolvedValue(makeProject('D:/picked', 'picked'));

    const { result } = renderHook(() => useProjects());
    await act(async () => {
      const added = await result.current.add();
      expect(added?.path).toBe('D:/picked');
    });
    expect(mockDialogOpen).toHaveBeenCalledWith({
      directory: true,
      multiple: false,
    });
    expect(mockProjectAdd).toHaveBeenCalledWith('D:/picked');
    expect(useProjectStore.getState().trackedProjects).toHaveLength(1);
  });

  it('add returns null when the picker is cancelled', async () => {
    mockDialogOpen.mockResolvedValue(null);
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.add()).toBeNull();
    });
    expect(mockProjectAdd).not.toHaveBeenCalled();
  });

  it('add reports backend failures', async () => {
    mockDialogOpen.mockResolvedValue('D:/picked');
    mockProjectAdd.mockRejectedValue(new Error('io error'));
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.add()).toBeNull();
    });
  });

  it('add returns null when the dialog throws', async () => {
    mockDialogOpen.mockRejectedValue(new Error('dialog crashed'));
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.add()).toBeNull();
    });
    expect(mockProjectAdd).not.toHaveBeenCalled();
  });

  it('add does nothing outside tauri', async () => {
    mockIsTauri.mockReturnValue(false);
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.add()).toBeNull();
    });
    expect(mockDialogOpen).not.toHaveBeenCalled();
  });

  it('remove deletes from backend and store', async () => {
    useProjectStore.getState().upsertProject(makeProject('D:/a', 'a'));
    mockProjectRemove.mockResolvedValue(undefined);

    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.remove('D:/a')).toBe(true);
    });
    expect(useProjectStore.getState().trackedProjects).toHaveLength(0);
  });

  it('remove returns false on failure', async () => {
    mockProjectRemove.mockRejectedValue(new Error('permission denied'));
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.remove('D:/a')).toBe(false);
    });
  });

  it('refresh toggles refreshing and upserts', async () => {
    mockProjectRefresh.mockResolvedValue(makeProject('D:/a', 'refreshed'));
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      const refreshed = await result.current.refresh('D:/a');
      expect(refreshed?.name).toBe('refreshed');
    });
    expect(useProjectStore.getState().refreshingPaths['D:/a']).toBeUndefined();
  });

  it('refresh returns null on failure', async () => {
    mockProjectRefresh.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.refresh('D:/a')).toBeNull();
    });
  });

  it('get fetches a single project and upserts when found', async () => {
    mockProjectGet.mockResolvedValue(makeProject('D:/a', 'a'));
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.get('D:/a')).not.toBeNull();
    });
    expect(useProjectStore.getState().trackedProjects).toHaveLength(1);
  });

  it('get tolerates a null project', async () => {
    mockProjectGet.mockResolvedValue(null);
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.get('D:/a')).toBeNull();
    });
    expect(useProjectStore.getState().trackedProjects).toHaveLength(0);
  });

  it('get reports errors', async () => {
    mockProjectGet.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useProjects());
    await act(async () => {
      expect(await result.current.get('D:/a')).toBeNull();
    });
  });

  it('setActiveProject mirrors selection into useProjectPath', () => {
    const { result } = renderHook(() => useProjects());
    act(() => {
      result.current.setActiveProject('D:/a');
    });
    expect(useProjectStore.getState().activeProjectPath).toBe('D:/a');
    expect(mockSetProjectPath).toHaveBeenCalledWith('D:/a');
  });
});
