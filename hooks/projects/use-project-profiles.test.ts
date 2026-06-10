import { renderHook, act, waitFor } from '@testing-library/react';
import { useProjectProfiles } from './use-project-profiles';
import { useProjectStore } from '@/lib/stores/project';
import type { TrackedProject } from '@/types/projects';

const mockListProfiles = jest.fn();
const mockSetActiveProfile = jest.fn();
const mockApplyProfile = jest.fn();
const mockIsTauri = jest.fn(() => true);

jest.mock('@/lib/tauri', () => ({
  isTauri: () => mockIsTauri(),
  manifestListProfiles: (...args: unknown[]) => mockListProfiles(...args),
  projectSetActiveProfile: (...args: unknown[]) => mockSetActiveProfile(...args),
  projectApplyProfile: (...args: unknown[]) => mockApplyProfile(...args),
}));

jest.mock('sonner', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

function makeProject(path: string, activeProfile: string | null): TrackedProject {
  return {
    path,
    name: 'proj',
    detected: [],
    activeProfile,
    lastAppliedLockHash: null,
    hasManifest: true,
    addedAt: '2026-06-08T00:00:00Z',
    lastSeen: '2026-06-08T00:00:00Z',
  };
}

describe('useProjectProfiles', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
    mockListProfiles.mockResolvedValue([]);
    useProjectStore.setState({ trackedProjects: [] });
  });

  it('lists profiles for the project path', async () => {
    mockListProfiles.mockResolvedValue(['dev', 'ci']);
    const { result } = renderHook(() => useProjectProfiles('D:/a'));
    await waitFor(() => expect(result.current.profiles).toEqual(['dev', 'ci']));
    expect(mockListProfiles).toHaveBeenCalledWith({ kind: 'project', dir: 'D:/a' });
  });

  it('returns empty profiles with no path', async () => {
    const { result } = renderHook(() => useProjectProfiles(null));
    await waitFor(() => expect(result.current.profiles).toEqual([]));
    expect(mockListProfiles).not.toHaveBeenCalled();
  });

  it('degrades silently on listing failure', async () => {
    mockListProfiles.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useProjectProfiles('D:/a'));
    await waitFor(() => expect(result.current.profiles).toEqual([]));
  });

  it('reads the active profile from the tracked project', async () => {
    useProjectStore.getState().setTrackedProjects([makeProject('D:/a', 'dev')]);
    const { result } = renderHook(() => useProjectProfiles('D:/a'));
    await waitFor(() => expect(result.current.activeProfile).toBe('dev'));
  });

  it('switchProfile persists then applies', async () => {
    mockSetActiveProfile.mockResolvedValue(makeProject('D:/a', 'ci'));
    mockApplyProfile.mockResolvedValue({ planned: [] });

    const { result } = renderHook(() => useProjectProfiles('D:/a'));
    await act(async () => {
      const report = await result.current.switchProfile('ci');
      expect(report).not.toBeNull();
    });
    expect(mockSetActiveProfile).toHaveBeenCalledWith('D:/a', 'ci');
    expect(mockApplyProfile).toHaveBeenCalledWith('D:/a');
    expect(useProjectStore.getState().trackedProjects[0].activeProfile).toBe('ci');
  });

  it('switchProfile returns null without a path', async () => {
    const { result } = renderHook(() => useProjectProfiles(null));
    await act(async () => {
      expect(await result.current.switchProfile('ci')).toBeNull();
    });
  });

  it('switchProfile reports failures', async () => {
    mockSetActiveProfile.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useProjectProfiles('D:/a'));
    await act(async () => {
      expect(await result.current.switchProfile('ci')).toBeNull();
    });
    expect(result.current.switching).toBe(false);
  });
});
