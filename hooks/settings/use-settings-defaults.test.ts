import { renderHook, act, waitFor } from '@testing-library/react';

const mockConfigListDefaults = jest.fn<Promise<[string, string][]>, []>();
const mockIsTauri = jest.fn<boolean, []>();

jest.mock('@/lib/tauri', () => ({
  configListDefaults: () => mockConfigListDefaults(),
  isTauri: () => mockIsTauri(),
}));

import { useSettingsDefaults } from './use-settings-defaults';
import { SETTINGS_DEFAULTS } from '@/lib/constants/settings-defaults';

describe('useSettingsDefaults', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('serves static defaults synchronously in web mode', () => {
    mockIsTauri.mockReturnValue(false);

    const { result } = renderHook(() => useSettingsDefaults());

    expect(result.current.source).toBe('static');
    expect(result.current.get('general.parallel_downloads')).toBe('4');
    expect(result.current.all).toEqual(SETTINGS_DEFAULTS);
    expect(mockConfigListDefaults).not.toHaveBeenCalled();
  });

  it('overlays backend defaults on desktop', async () => {
    mockIsTauri.mockReturnValue(true);
    mockConfigListDefaults.mockResolvedValue([
      ['general.parallel_downloads', '4'],
      ['shortcuts.toggle_window', 'CmdOrCtrl+Shift+Space'],
    ]);

    const { result } = renderHook(() => useSettingsDefaults());

    await waitFor(() => expect(result.current.source).toBe('backend'));
    // Backend supplies keys the static map does not know about.
    expect(result.current.get('shortcuts.toggle_window')).toBe('CmdOrCtrl+Shift+Space');
    // Static keys remain available even if absent from the backend response.
    expect(result.current.get('network.timeout')).toBe('30');
  });

  it('keeps static defaults when the backend call fails', async () => {
    mockIsTauri.mockReturnValue(true);
    let rejectCall: (err: Error) => void = () => {};
    mockConfigListDefaults.mockReturnValue(
      new Promise((_, reject) => {
        rejectCall = reject;
      }),
    );

    const { result } = renderHook(() => useSettingsDefaults());
    await act(async () => {
      rejectCall(new Error('ipc unavailable'));
    });

    expect(result.current.source).toBe('static');
    expect(result.current.get('general.parallel_downloads')).toBe('4');
  });

  it('warns about drift between static and backend defaults in development', async () => {
    mockIsTauri.mockReturnValue(true);
    mockConfigListDefaults.mockResolvedValue([
      ['general.parallel_downloads', '8'], // drifted from static "4"
    ]);
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const { result } = renderHook(() => useSettingsDefaults());
    await waitFor(() => expect(result.current.source).toBe('backend'));

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('settings defaults drift'),
      expect.arrayContaining([
        expect.objectContaining({ key: 'general.parallel_downloads' }),
      ]),
    );
    // Backend wins on drift.
    expect(result.current.get('general.parallel_downloads')).toBe('8');
    warnSpy.mockRestore();
  });

  it('does not warn when backend matches the static map', async () => {
    mockIsTauri.mockReturnValue(true);
    mockConfigListDefaults.mockResolvedValue([['network.timeout', '30']]);
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const { result } = renderHook(() => useSettingsDefaults());
    await waitFor(() => expect(result.current.source).toBe('backend'));

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
