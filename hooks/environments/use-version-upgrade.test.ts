import { renderHook, act, waitFor } from '@testing-library/react';
import { useVersionUpgrade } from './use-version-upgrade';
import type { OutdatedReport, PinDiff } from '@/lib/tauri';

jest.mock('@/lib/tauri', () => ({
  isTauri: jest.fn(() => true),
  envPinWriteback: jest.fn(),
  envPinPreview: jest.fn(),
}));

import * as tauri from '@/lib/tauri';

const mockIsTauri = tauri.isTauri as jest.MockedFunction<typeof tauri.isTauri>;
const mockEnvPinWriteback = tauri.envPinWriteback as jest.MockedFunction<
  typeof tauri.envPinWriteback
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
  newValue: '20',
  oldContent: '20\n',
  newContent: '20\n',
  created: false,
  unchanged: true,
};

describe('useVersionUpgrade', () => {
  const installVersion = jest.fn();
  const setGlobalVersion = jest.fn();
  const onCompleted = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
    installVersion.mockResolvedValue(undefined);
    setGlobalVersion.mockResolvedValue(undefined);
    mockEnvPinWriteback.mockResolvedValue(DIFF);
    mockEnvPinPreview.mockResolvedValue(DIFF);
  });

  function setup() {
    return renderHook(() =>
      useVersionUpgrade({ installVersion, setGlobalVersion, onCompleted }),
    );
  }

  it('upgrade mode installs the within-precision target, writes the pin, then prompts migration', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'upgrade');
    });

    expect(installVersion).toHaveBeenCalledWith('node', '20.12.2', 'fnm');
    expect(mockEnvPinWriteback).toHaveBeenCalledWith(
      expect.objectContaining({
        envType: 'node',
        source: '.nvmrc',
        projectDir: 'D:\\proj',
        filePath: 'D:\\proj\\.nvmrc',
        newVersion: '20.12.2',
      }),
    );
    expect(setGlobalVersion).not.toHaveBeenCalled();
    expect(result.current.migrateOpen).toBe(true);
    expect(result.current.phase).toBe('migratePrompt');
  });

  it('bump mode targets the absolute latest', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'bump');
    });
    expect(installVersion).toHaveBeenCalledWith('node', '22.2.0', 'fnm');
  });

  it('global pins switch the global version instead of writing files', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(
        report({ pinSourceType: 'global', pinSource: 'global', pinSourcePath: null }),
        'upgrade',
      );
    });
    expect(setGlobalVersion).toHaveBeenCalledWith('node', '20.12.2', 'fnm');
    expect(mockEnvPinWriteback).not.toHaveBeenCalled();
  });

  it('skips the install when the target is already current', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(
        report({ currentResolved: '20.12.2', isOutdatedMatching: false }),
        'upgrade',
      );
    });
    expect(installVersion).not.toHaveBeenCalled();
    // No old version to migrate from -> finishes directly.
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
    expect(installVersion).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
  });

  it('short-circuits to error when the install fails', async () => {
    installVersion.mockRejectedValue(new Error('download failed'));
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'upgrade');
    });
    expect(result.current.phase).toBe('error');
    expect(result.current.error).toContain('download failed');
    expect(mockEnvPinWriteback).not.toHaveBeenCalled();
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

  it('previewPin opens the diff dialog without writing', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.previewPin(report(), 'upgrade');
    });
    expect(mockEnvPinPreview).toHaveBeenCalled();
    expect(mockEnvPinWriteback).not.toHaveBeenCalled();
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
    expect(installVersion).toHaveBeenCalledWith('node', '20.12.2', 'fnm');
  });

  it('does nothing outside Tauri', async () => {
    mockIsTauri.mockReturnValue(false);
    const { result } = setup();
    await act(async () => {
      await result.current.startUpgrade(report(), 'upgrade');
    });
    expect(installVersion).not.toHaveBeenCalled();
  });
});
