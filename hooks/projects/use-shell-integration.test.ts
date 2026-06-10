import { renderHook, act } from '@testing-library/react';
import { useShellIntegration } from './use-shell-integration';
import { useProjectStore } from '@/lib/stores/project';
import type { HookInstallStatus } from '@/types/projects';

const mockShellHookStatus = jest.fn();
const mockShellHookInstall = jest.fn();
const mockShellHookUninstall = jest.fn();
const mockShellHookGenerate = jest.fn();
const mockIsTauri = jest.fn(() => true);

jest.mock('@/lib/tauri', () => ({
  isTauri: () => mockIsTauri(),
  shellHookStatus: (...args: unknown[]) => mockShellHookStatus(...args),
  shellHookInstall: (...args: unknown[]) => mockShellHookInstall(...args),
  shellHookUninstall: (...args: unknown[]) => mockShellHookUninstall(...args),
  shellHookGenerate: (...args: unknown[]) => mockShellHookGenerate(...args),
}));

jest.mock('sonner', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

function status(
  shell: string,
  installed: boolean,
  supported = true,
): HookInstallStatus {
  return { shell, configPath: null, installed, supported, note: null };
}

describe('useShellIntegration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(true);
    useProjectStore.setState({ shellStatus: null, shellIntegrationDismissed: false });
  });

  it('detects shells and writes status to the store', async () => {
    const result = [status('bash', false), status('cmd', false, false)];
    mockShellHookStatus.mockResolvedValue(result);

    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      expect(await hook.current.detect()).toEqual(result);
    });
    expect(useProjectStore.getState().shellStatus).toEqual(result);
  });

  it('detect returns empty outside tauri', async () => {
    mockIsTauri.mockReturnValue(false);
    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      expect(await hook.current.detect()).toEqual([]);
    });
    expect(mockShellHookStatus).not.toHaveBeenCalled();
  });

  it('detect reports errors', async () => {
    mockShellHookStatus.mockRejectedValue(new Error('boom'));
    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      expect(await hook.current.detect()).toEqual([]);
    });
  });

  it('install re-detects after installing', async () => {
    mockShellHookInstall.mockResolvedValue(status('bash', true));
    mockShellHookStatus.mockResolvedValue([status('bash', true)]);

    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      const r = await hook.current.install('bash');
      expect(r?.installed).toBe(true);
    });
    expect(mockShellHookStatus).toHaveBeenCalled();
  });

  it('install reports failures', async () => {
    mockShellHookInstall.mockRejectedValue(new Error('io error'));
    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      expect(await hook.current.install('bash')).toBeNull();
    });
  });

  it('uninstall re-detects after uninstalling', async () => {
    mockShellHookUninstall.mockResolvedValue(status('bash', false));
    mockShellHookStatus.mockResolvedValue([status('bash', false)]);

    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      const r = await hook.current.uninstall('bash');
      expect(r?.installed).toBe(false);
    });
    expect(mockShellHookStatus).toHaveBeenCalled();
  });

  it('uninstall reports failures', async () => {
    mockShellHookUninstall.mockRejectedValue(new Error('boom'));
    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      expect(await hook.current.uninstall('bash')).toBeNull();
    });
  });

  it('generate returns a snippet', async () => {
    mockShellHookGenerate.mockResolvedValue({
      shell: 'bash',
      snippet: 'eval ...',
      markerBegin: '# >>>',
      markerEnd: '# <<<',
    });
    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      const snip = await hook.current.generate('bash');
      expect(snip?.snippet).toBe('eval ...');
    });
  });

  it('generate returns null outside tauri and reports errors', async () => {
    mockIsTauri.mockReturnValue(false);
    const { result: hook } = renderHook(() => useShellIntegration());
    await act(async () => {
      expect(await hook.current.generate('bash')).toBeNull();
    });

    mockIsTauri.mockReturnValue(true);
    mockShellHookGenerate.mockRejectedValue(new Error('boom'));
    await act(async () => {
      expect(await hook.current.generate('bash')).toBeNull();
    });
  });

  it('dismiss sets the dismissed flag', () => {
    const { result: hook } = renderHook(() => useShellIntegration());
    act(() => {
      hook.current.dismiss();
    });
    expect(useProjectStore.getState().shellIntegrationDismissed).toBe(true);
  });
});
