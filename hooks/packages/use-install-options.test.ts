import { renderHook, act } from '@testing-library/react';
import { useInstallOptions } from './use-install-options';

const mockInstallOptionsGet = jest.fn();
const mockInstallOptionsSet = jest.fn();
const mockInstallOptionsReset = jest.fn();
const mockInstallOptionsListOverrides = jest.fn();

jest.mock('@/lib/tauri', () => ({
  installOptionsGet: (...args: unknown[]) => mockInstallOptionsGet(...args),
  installOptionsSet: (...args: unknown[]) => mockInstallOptionsSet(...args),
  installOptionsReset: (...args: unknown[]) => mockInstallOptionsReset(...args),
  installOptionsListOverrides: (...args: unknown[]) =>
    mockInstallOptionsListOverrides(...args),
}));

jest.mock('sonner', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

describe('useInstallOptions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockInstallOptionsListOverrides.mockResolvedValue([]);
  });

  it('getOptions returns the resolved view', async () => {
    const view = {
      provider: 'npm',
      package: 'typescript',
      provider_defaults: null,
      package_override: { scope: 'user' },
      effective: { scope: 'user' },
      has_custom_options: true,
    };
    mockInstallOptionsGet.mockResolvedValue(view);

    const { result } = renderHook(() => useInstallOptions());
    await act(async () => {
      expect(await result.current.getOptions('npm', 'typescript')).toEqual(view);
    });
    expect(mockInstallOptionsGet).toHaveBeenCalledWith('npm', 'typescript');
  });

  it('setOptions persists and refreshes the override key set', async () => {
    mockInstallOptionsSet.mockResolvedValue(undefined);
    mockInstallOptionsListOverrides.mockResolvedValue(['npm/typescript']);

    const { result } = renderHook(() => useInstallOptions());
    await act(async () => {
      expect(
        await result.current.setOptions({ scope: 'user' }, 'npm', 'typescript'),
      ).toBe(true);
    });

    expect(mockInstallOptionsSet).toHaveBeenCalledWith(
      { scope: 'user' },
      'npm',
      'typescript',
    );
    expect(result.current.hasCustomOptions('npm', 'typescript')).toBe(true);
    expect(result.current.hasCustomOptions('npm', 'other')).toBe(false);
  });

  it('hasCustomOptions normalizes provider and package casing', async () => {
    mockInstallOptionsListOverrides.mockResolvedValue(['npm/@types/node']);

    const { result } = renderHook(() => useInstallOptions());
    await act(async () => {
      await result.current.refreshOverrideKeys();
    });

    expect(result.current.hasCustomOptions('NPM', ' @Types/Node ')).toBe(true);
  });

  it('resetOptions reports whether an entry was removed', async () => {
    mockInstallOptionsReset.mockResolvedValue(true);

    const { result } = renderHook(() => useInstallOptions());
    await act(async () => {
      expect(await result.current.resetOptions('npm', 'typescript')).toBe(true);
    });
    expect(mockInstallOptionsReset).toHaveBeenCalledWith('npm', 'typescript');
  });

  it('surfaces errors as toast and returns safe fallbacks', async () => {
    mockInstallOptionsGet.mockRejectedValue(new Error('boom'));
    mockInstallOptionsSet.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useInstallOptions());
    await act(async () => {
      expect(await result.current.getOptions('npm', 'typescript')).toBeNull();
      expect(await result.current.setOptions({}, 'npm', 'typescript')).toBe(false);
    });
  });
});
