import { renderHook, act, waitFor } from '@testing-library/react';
import { useProjectManifest } from './use-project-manifest';
import { useProjectStore } from '@/lib/stores/project';
import type {
  ManifestCheckReport,
  ManifestDocument,
} from '@/types/manifest';

const mockApplyProfile = jest.fn();
const mockSyncLocalPins = jest.fn();
const mockIsTauri = jest.fn(() => true);

jest.mock('@/lib/tauri', () => ({
  isTauri: () => mockIsTauri(),
  projectApplyProfile: (...args: unknown[]) => mockApplyProfile(...args),
  manifestSyncLocalPins: (...args: unknown[]) => mockSyncLocalPins(...args),
}));

jest.mock('sonner', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const mockChangeScope = jest.fn().mockResolvedValue(undefined);
const mockCheck = jest.fn();
const mockDump = jest.fn();
const mockRefreshProfiles = jest.fn().mockResolvedValue([]);

jest.mock('@/hooks/packages/use-manifest', () => ({
  useManifest: () => ({
    changeScope: mockChangeScope,
    check: mockCheck,
    dump: mockDump,
    refreshProfiles: mockRefreshProfiles,
    scope: { kind: 'project', dir: 'D:/a' },
  }),
}));

const report: ManifestCheckReport = {
  entries: [],
  satisfied: 1,
  missing: 0,
  outdated: 0,
  extraneous: 0,
  incompatible: 0,
  drift: false,
};

const doc: ManifestDocument = {
  manifest_version: 1,
  project: {},
  environments: { node: '20' },
  packages: [],
};

describe('useProjectManifest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
    mockCheck.mockResolvedValue(report);
    mockDump.mockResolvedValue(doc);
    useProjectStore.setState({ driftByPath: {}, manifestByPath: {} });
  });

  it('computes drift and manifest on mount and writes them to the store', async () => {
    renderHook(() => useProjectManifest('D:/a'));
    await waitFor(() => {
      expect(useProjectStore.getState().driftByPath['D:/a']).toEqual(report);
      expect(useProjectStore.getState().manifestByPath['D:/a']).toEqual(doc);
    });
    expect(mockChangeScope).toHaveBeenCalledWith({ kind: 'project', dir: 'D:/a' });
  });

  it('does nothing without a project path', async () => {
    renderHook(() => useProjectManifest(null));
    await Promise.resolve();
    expect(mockChangeScope).not.toHaveBeenCalled();
  });

  it('apply delegates to project_apply_profile', async () => {
    mockApplyProfile.mockResolvedValue({ planned: ['x'] });
    const { result } = renderHook(() => useProjectManifest('D:/a'));
    await act(async () => {
      const r = await result.current.apply();
      expect(r?.planned).toEqual(['x']);
    });
    expect(mockApplyProfile).toHaveBeenCalledWith('D:/a');
  });

  it('apply reports errors', async () => {
    mockApplyProfile.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useProjectManifest('D:/a'));
    await act(async () => {
      expect(await result.current.apply()).toBeNull();
    });
  });

  it('syncLocalPins folds pins and recomputes drift', async () => {
    mockSyncLocalPins.mockResolvedValue(doc);
    const { result } = renderHook(() => useProjectManifest('D:/a'));
    await act(async () => {
      const r = await result.current.syncLocalPins();
      expect(r).toEqual(doc);
    });
    expect(mockSyncLocalPins).toHaveBeenCalledWith({ kind: 'project', dir: 'D:/a' });
    expect(useProjectStore.getState().manifestByPath['D:/a']).toEqual(doc);
  });

  it('syncLocalPins returns null without a path', async () => {
    const { result } = renderHook(() => useProjectManifest(null));
    await act(async () => {
      expect(await result.current.syncLocalPins()).toBeNull();
    });
  });

  it('syncLocalPins reports errors', async () => {
    mockSyncLocalPins.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useProjectManifest('D:/a'));
    await act(async () => {
      expect(await result.current.syncLocalPins()).toBeNull();
    });
  });
});
