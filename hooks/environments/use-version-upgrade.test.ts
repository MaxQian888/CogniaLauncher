import { renderHook, act, waitFor } from '@testing-library/react';
import { useVersionUpgrade } from './use-version-upgrade';
import type { EnvUpgradeResult, OutdatedReport, PinDiff } from '@/lib/tauri';

jest.mock('@/lib/tauri', () => ({
  isTauri: jest.fn(() => true),
  envUpgrade: jest.fn(),
  envPinPreview: jest.fn(),
}));

import * as tauri from '@/lib/tauri';

const mockIsTauri = tauri.isTauri as jest.MockedFunction<typeof tauri.isTauri>;
const mockEnvUpgrade = tauri.envUpgrade as jest.MockedFunction<
  typeof tauri.envUpgrade
>;
const mockEnvPinPreview = tauri.envPinPreview as jest.MockedFunction<
  typeof tauri.envPinPreview
>;

function report(overrides: Partial<OutdatedReport> = {}): OutdatedReport {
  return {
    envType: 'node',
    providerId: 'fnm',
    pinnedSpec: '20',
    pinSource: '.nvmrc',
    pinSourcePath: 'D:\\proj\\.nvmrc',
    pinSourceType: 'local',
    currentResolved: '20.11.1',
    newestMatching: '20.12.2',
    absoluteLatest: '22.2.0',
    isOutdatedMatching: true,
    isOutdatedBump: true,
    ...overrides,
  };
}

const DIFF: PinDiff = {
  path: 'D:\\proj\\.nvmrc',
  source: '.nvmrc',
  field: null,
  oldValue: '20',
  newValue: '20.12.2',
  oldContent: '20\n',
  newContent: '20.12.2\n',
  created: false,
  unchanged: false,
};

function upgradeResult(
  overrides: Partial<EnvUpgradeResult> = {},
): EnvUpgradeResult {
  return {
    envType: 'node',
    providerId: 'fnm',
    fromVersion: '20.11.1',
    toVersion: '20.12.2',
    installed: true,
    pinDiff: DIFF,
    globalSwitched: false,
    migrate: null,
    cleanup: null,
    ...overrides,
  };
}

describe('useVersionUpgrade', () => {
  const setGlobalVersion = jest.fn();
  const onCompleted = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
    setGlobalVersion.mockResolvedValue(undefined);
    mockEnvUpgrade.mockResolvedValue(upgradeResult());
    mockEnvPinPreview.mockResolvedValue(DIFF);
  });

  function setup() {
    return renderHook(() =>
      useVersionUpgrade({ setGlobalVersion, onCompleted }),
    );
  }

  it('upgrade mode runs the backend orchestration (install + pin, dialogs stay interactive)', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'upgrade');
    });

    expect(mockEnvUpgrade).toHaveBeenCalledWith(
      'node',
      'D:\\proj\\.nvmrc',
      { kind: 'matching' },
      expect.objectContaining({
        providerId: 'fnm',
        writeBack: true,
        migratePackages: false,
        cleanupOld: false,
      }),
    );
    expect(result.current.lastDiff).toEqual(DIFF);
    // The backend wrote a file pin — no store-level global switch needed.
    expect(setGlobalVersion).not.toHaveBeenCalled();
    expect(result.current.migrateOpen).toBe(true);
    expect(result.current.phase).toBe('migratePrompt');
  });

  it('bump mode targets the absolute latest', async () => {
    mockEnvUpgrade.mockResolvedValue(upgradeResult({ toVersion: '22.2.0' }));
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'bump');
    });
    expect(mockEnvUpgrade).toHaveBeenCalledWith(
      'node',
      'D:\\proj\\.nvmrc',
      { kind: 'bump' },
      expect.anything(),
    );
  });

  it('mirrors a backend global switch into the environments store', async () => {
    mockEnvUpgrade.mockResolvedValue(
      upgradeResult({ globalSwitched: true, pinDiff: null }),
    );
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(
        report({ pinSourceType: 'global', pinSource: 'global', pinSourcePath: null }),
        'upgrade',
      );
    });
    expect(setGlobalVersion).toHaveBeenCalledWith('node', '20.12.2', 'fnm');
  });

  it('finishes directly when no old version remains to migrate', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(
        report({ currentResolved: '20.12.2', isOutdatedMatching: false }),
        'upgrade',
      );
    });
    expect(result.current.migrateOpen).toBe(false);
    expect(onCompleted).toHaveBeenCalled();
  });

  it('does nothing when no target version exists', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(
        report({ newestMatching: null }),
        'upgrade',
      );
    });
    expect(mockEnvUpgrade).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
  });

  it('short-circuits to error when the backend upgrade fails', async () => {
    mockEnvUpgrade.mockRejectedValue(new Error('download failed'));
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'upgrade');
    });
    expect(result.current.phase).toBe('error');
    expect(result.current.error).toContain('download failed');
    expect(setGlobalVersion).not.toHaveBeenCalled();
  });

  it('migrate completion chains into the cleanup prompt and finishing', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'upgrade');
    });
    act(() => {
      result.current.completeMigrate(true);
    });
    expect(result.current.cleanupOpen).toBe(true);
    await act(async () => {
      await result.current.completeCleanup();
    });
    await waitFor(() => {
      expect(onCompleted).toHaveBeenCalled();
    });
    expect(result.current.phase).toBe('idle');
  });

  it('skipping migration finishes immediately', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'upgrade');
    });
    await act(async () => {
      result.current.completeMigrate(false);
    });
    await waitFor(() => {
      expect(onCompleted).toHaveBeenCalled();
    });
    expect(result.current.cleanupOpen).toBe(false);
  });

  it('previewPin opens the diff dialog without upgrading', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.previewPin(report(), 'upgrade');
    });
    expect(mockEnvPinPreview).toHaveBeenCalled();
    expect(mockEnvUpgrade).not.toHaveBeenCalled();
    expect(result.current.diffOpen).toBe(true);
    expect(result.current.pendingDiff).toEqual(DIFF);
  });

  it('confirming the preview runs the full upgrade', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.previewPin(report(), 'upgrade');
    });
    await act(async () => {
      await result.current.confirmPreview();
    });
    expect(result.current.diffOpen).toBe(false);
    expect(mockEnvUpgrade).toHaveBeenCalled();
  });

  it('does nothing outside Tauri', async () => {
    mockIsTauri.mockReturnValue(false);
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'upgrade');
    });
    expect(mockEnvUpgrade).not.toHaveBeenCalled();
  });
});
