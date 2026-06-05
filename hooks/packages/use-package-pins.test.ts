import { renderHook, act } from '@testing-library/react';
import { usePackagePins } from './use-package-pins';
import type { PackagePin } from '@/types/tauri';

const mockPinSet = jest.fn();
const mockPinRemove = jest.fn();
const mockPinList = jest.fn();
const mockIgnoredUpdateAdd = jest.fn();
const mockIgnoredUpdateRemove = jest.fn();
const mockIgnoredUpdateList = jest.fn();

jest.mock('@/lib/tauri', () => ({
  pinSet: (...args: unknown[]) => mockPinSet(...args),
  pinRemove: (...args: unknown[]) => mockPinRemove(...args),
  pinList: (...args: unknown[]) => mockPinList(...args),
  ignoredUpdateAdd: (...args: unknown[]) => mockIgnoredUpdateAdd(...args),
  ignoredUpdateRemove: (...args: unknown[]) => mockIgnoredUpdateRemove(...args),
  ignoredUpdateList: (...args: unknown[]) => mockIgnoredUpdateList(...args),
}));

jest.mock('sonner', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const samplePin = (overrides: Partial<PackagePin> = {}): PackagePin => ({
  provider: 'npm',
  package: 'typescript',
  kind: 'gating',
  gated_version_pattern: '5.4.*',
  created_at: '2026-06-05T00:00:00Z',
  note: null,
  ...overrides,
});

describe('usePackagePins', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPinList.mockResolvedValue([]);
    mockIgnoredUpdateList.mockResolvedValue([]);
  });

  it('refresh loads pins and ignored updates', async () => {
    mockPinList.mockResolvedValue([samplePin()]);
    mockIgnoredUpdateList.mockResolvedValue([
      {
        provider: 'npm',
        package: 'moment',
        ignored_version: '*',
        created_at: '2026-06-05T00:00:00Z',
      },
    ]);

    const { result } = renderHook(() => usePackagePins());
    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.pins).toHaveLength(1);
    expect(result.current.ignoredUpdates).toHaveLength(1);
  });

  it('setPin invokes pin_set and refreshes the snapshot', async () => {
    const created = samplePin();
    mockPinSet.mockResolvedValue(created);
    mockPinList.mockResolvedValue([created]);

    const { result } = renderHook(() => usePackagePins());
    let returned: PackagePin | null = null;
    await act(async () => {
      returned = await result.current.setPin({
        name: 'npm:typescript',
        kind: 'gating',
        gatedVersionPattern: '5.4.*',
      });
    });

    expect(mockPinSet).toHaveBeenCalledWith(
      'npm:typescript',
      'gating',
      '5.4.*',
      undefined,
    );
    expect(returned).toEqual(created);
    expect(result.current.pins).toHaveLength(1);
  });

  it('setPin surfaces backend errors as toast and returns null', async () => {
    mockPinSet.mockRejectedValue(new Error('invalid pattern'));

    const { result } = renderHook(() => usePackagePins());
    let returned: PackagePin | null = samplePin();
    await act(async () => {
      returned = await result.current.setPin({
        name: 'npm:typescript',
        kind: 'gating',
        gatedVersionPattern: 'not-a-pattern',
      });
    });

    expect(returned).toBeNull();
  });

  it('findPin prefers provider-qualified entries over any-provider', async () => {
    mockPinList.mockResolvedValue([
      samplePin({ provider: '', kind: 'pinning', gated_version_pattern: null }),
      samplePin({ provider: 'npm', kind: 'blocking', gated_version_pattern: null }),
    ]);

    const { result } = renderHook(() => usePackagePins());
    await act(async () => {
      await result.current.refreshPins();
    });

    expect(result.current.findPin('typescript', 'npm')?.kind).toBe('blocking');
    expect(result.current.findPin('typescript', 'pip')?.kind).toBe('pinning');
    expect(result.current.getPinKind('unknown', 'npm')).toBeUndefined();
  });

  it('ignoreUpdate / unignoreUpdate mutate the ignore list', async () => {
    mockIgnoredUpdateAdd.mockResolvedValue(undefined);
    mockIgnoredUpdateRemove.mockResolvedValue(true);

    const { result } = renderHook(() => usePackagePins());
    await act(async () => {
      expect(await result.current.ignoreUpdate('npm:left-pad', '2.0.0')).toBe(true);
      expect(await result.current.unignoreUpdate('npm:left-pad', '2.0.0')).toBe(true);
    });

    expect(mockIgnoredUpdateAdd).toHaveBeenCalledWith('npm:left-pad', '2.0.0');
    expect(mockIgnoredUpdateRemove).toHaveBeenCalledWith('npm:left-pad', '2.0.0');
  });
});
