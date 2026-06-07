import { renderHook, act } from '@testing-library/react';
import { useManifest } from './use-manifest';

const mockManifestPaths = jest.fn();
const mockManifestDump = jest.fn();
const mockManifestCheck = jest.fn();
const mockManifestApply = jest.fn();
const mockManifestCleanup = jest.fn();
const mockManifestUpdate = jest.fn();
const mockManifestLockRead = jest.fn();
const mockManifestListProfiles = jest.fn();
const mockManifestTrustStatus = jest.fn();
const mockManifestTrustGrant = jest.fn();
const mockManifestTrustRevoke = jest.fn();

jest.mock('@/lib/tauri', () => ({
  manifestPaths: (...args: unknown[]) => mockManifestPaths(...args),
  manifestDump: (...args: unknown[]) => mockManifestDump(...args),
  manifestCheck: (...args: unknown[]) => mockManifestCheck(...args),
  manifestApply: (...args: unknown[]) => mockManifestApply(...args),
  manifestCleanup: (...args: unknown[]) => mockManifestCleanup(...args),
  manifestUpdate: (...args: unknown[]) => mockManifestUpdate(...args),
  manifestLockRead: (...args: unknown[]) => mockManifestLockRead(...args),
  manifestListProfiles: (...args: unknown[]) => mockManifestListProfiles(...args),
  manifestTrustStatus: (...args: unknown[]) => mockManifestTrustStatus(...args),
  manifestTrustGrant: (...args: unknown[]) => mockManifestTrustGrant(...args),
  manifestTrustRevoke: (...args: unknown[]) => mockManifestTrustRevoke(...args),
}));

jest.mock('sonner', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const samplePaths = {
  manifest_path: 'D:/state/cognia.global.toml',
  lock_path: 'D:/state/cognia.global.lock',
  manifest_exists: true,
  lock_exists: false,
};

describe('useManifest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockManifestPaths.mockResolvedValue(samplePaths);
    mockManifestListProfiles.mockResolvedValue([]);
  });

  it('defaults to the global scope and resolves paths', async () => {
    const { result } = renderHook(() => useManifest());
    expect(result.current.scope).toEqual({ kind: 'global' });

    await act(async () => {
      await result.current.refreshPaths();
    });
    expect(mockManifestPaths).toHaveBeenCalledWith({ kind: 'global' });
    expect(result.current.paths).toEqual(samplePaths);
  });

  it('changeScope resets reports and re-resolves paths', async () => {
    mockManifestCheck.mockResolvedValue({
      entries: [],
      satisfied: 0,
      missing: 0,
      outdated: 0,
      extraneous: 0,
      incompatible: 0,
      drift: false,
    });

    const { result } = renderHook(() => useManifest());
    await act(async () => {
      await result.current.check();
    });
    expect(result.current.checkReport).not.toBeNull();

    await act(async () => {
      await result.current.changeScope({ kind: 'project', dir: 'D:/work' });
    });
    expect(result.current.scope).toEqual({ kind: 'project', dir: 'D:/work' });
    expect(result.current.checkReport).toBeNull();
    expect(mockManifestPaths).toHaveBeenLastCalledWith({
      kind: 'project',
      dir: 'D:/work',
    });
  });

  it('check stores the report and passes the profile through', async () => {
    const report = {
      entries: [],
      satisfied: 2,
      missing: 1,
      outdated: 0,
      extraneous: 0,
      incompatible: 0,
      drift: true,
    };
    mockManifestCheck.mockResolvedValue(report);

    const { result } = renderHook(() => useManifest());
    await act(async () => {
      expect(await result.current.check('ci')).toEqual(report);
    });
    expect(mockManifestCheck).toHaveBeenCalledWith({ kind: 'global' }, 'ci');
    expect(result.current.checkReport).toEqual(report);
  });

  it('apply forwards options and surfaces errors as null', async () => {
    mockManifestApply.mockResolvedValue({
      planned: ['npm:typescript@5.4.5'],
      result: null,
      environments_applied: [],
      environment_errors: [],
      lock_written: false,
      dry_run: true,
    });

    const { result } = renderHook(() => useManifest());
    await act(async () => {
      const report = await result.current.apply({ dry_run: true });
      expect(report?.planned).toEqual(['npm:typescript@5.4.5']);
    });
    expect(mockManifestApply).toHaveBeenCalledWith(
      { kind: 'global' },
      { dry_run: true },
    );

    mockManifestApply.mockRejectedValue(new Error('boom'));
    await act(async () => {
      expect(await result.current.apply()).toBeNull();
    });
  });

  it('refreshPaths populates the profile list (best-effort)', async () => {
    mockManifestListProfiles.mockResolvedValue(['ci', 'dev']);

    const { result } = renderHook(() => useManifest());
    await act(async () => {
      await result.current.refreshPaths();
    });
    expect(mockManifestListProfiles).toHaveBeenCalledWith({ kind: 'global' });
    expect(result.current.profiles).toEqual(['ci', 'dev']);

    // Listing failures degrade silently to an empty list (no toast).
    mockManifestListProfiles.mockRejectedValue(new Error('nope'));
    await act(async () => {
      await result.current.refreshProfiles();
    });
    expect(result.current.profiles).toEqual([]);
  });

  it('grantTrust forwards the hooks hash and reports failures', async () => {
    mockManifestTrustGrant.mockResolvedValue(undefined);

    const { result } = renderHook(() => useManifest());
    await act(async () => {
      expect(await result.current.grantTrust('hash123')).toBe(true);
    });
    expect(mockManifestTrustGrant).toHaveBeenCalledWith(
      { kind: 'global' },
      'hash123',
    );

    mockManifestTrustGrant.mockRejectedValue(new Error('stale hash'));
    await act(async () => {
      expect(await result.current.grantTrust('hash123')).toBe(false);
    });
  });

  it('readLock stores the lockfile document', async () => {
    const lock = {
      lockfile_version: 1,
      generated_at: '2026-06-06T00:00:00Z',
      generated_by: 'CogniaLauncher/0.1.0',
      environments: {},
      packages: [],
    };
    mockManifestLockRead.mockResolvedValue(lock);

    const { result } = renderHook(() => useManifest());
    await act(async () => {
      expect(await result.current.readLock()).toEqual(lock);
    });
    expect(result.current.lockfile).toEqual(lock);
  });
});
