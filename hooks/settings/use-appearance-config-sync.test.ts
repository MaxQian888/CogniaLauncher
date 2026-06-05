import { renderHook } from '@testing-library/react';
import { useAppearanceConfigSync } from './use-appearance-config-sync';

// Mock theme hook
const mockSetTheme = jest.fn();
jest.mock('next-themes', () => ({
  useTheme: () => ({ setTheme: mockSetTheme, theme: 'light' }),
}));

// Mock appearance store (store snapshot: light/blue/default/0.625/comfortable/false/auto)
const mockSetAccentColor = jest.fn();
const mockSetChartColorTheme = jest.fn();
const mockSetInterfaceRadius = jest.fn();
const mockSetInterfaceDensity = jest.fn();
const mockSetReducedMotion = jest.fn();
const mockSetWindowEffect = jest.fn();
jest.mock('@/lib/stores/appearance', () => ({
  useAppearanceStore: jest.fn(() => ({
    accentColor: 'blue',
    chartColorTheme: 'default',
    interfaceRadius: 0.625,
    interfaceDensity: 'comfortable',
    reducedMotion: false,
    windowEffect: 'auto',
    setAccentColor: mockSetAccentColor,
    setChartColorTheme: mockSetChartColorTheme,
    setInterfaceRadius: mockSetInterfaceRadius,
    setInterfaceDensity: mockSetInterfaceDensity,
    setReducedMotion: mockSetReducedMotion,
    setWindowEffect: mockSetWindowEffect,
  })),
}));

// Mock locale provider
const mockSetLocale = jest.fn();
jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: 'en',
    setLocale: mockSetLocale,
  }),
}));

// Mock toast
jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
  },
}));

const mockConfigSet = jest.fn().mockResolvedValue(undefined);
const mockIsTauri = jest.fn(() => false);
jest.mock('@/lib/tauri', () => ({
  configSet: (...args: unknown[]) => mockConfigSet(...args),
  isTauri: () => mockIsTauri(),
}));

import { toast } from 'sonner';

/** A full backend appearance config matching the mocked store values. */
const agreeingConfig: Record<string, string> = {
  'appearance.theme': 'light',
  'appearance.accent_color': 'blue',
  'appearance.chart_color_theme': 'default',
  'appearance.interface_radius': '0.625',
  'appearance.interface_density': 'comfortable',
  'appearance.reduced_motion': 'false',
  'appearance.window_effect': 'auto',
  'appearance.language': 'en',
};

describe('useAppearanceConfigSync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauri.mockReturnValue(false);
  });

  it('does nothing when config is empty', () => {
    renderHook(() => useAppearanceConfigSync({}));

    expect(mockSetTheme).not.toHaveBeenCalled();
    expect(mockSetAccentColor).not.toHaveBeenCalled();
    expect(mockConfigSet).not.toHaveBeenCalled();
  });

  it('adopts present backend values that differ from the store', () => {
    renderHook(() =>
      useAppearanceConfigSync({
        ...agreeingConfig,
        'appearance.theme': 'dark',
        'appearance.accent_color': 'purple',
        'appearance.chart_color_theme': 'ocean',
        'appearance.interface_radius': '0.75',
        'appearance.interface_density': 'compact',
        'appearance.reduced_motion': 'true',
        'appearance.window_effect': 'mica',
        'appearance.language': 'zh',
      }),
    );

    expect(mockSetTheme).toHaveBeenCalledWith('dark');
    expect(mockSetAccentColor).toHaveBeenCalledWith('purple');
    expect(mockSetChartColorTheme).toHaveBeenCalledWith('ocean');
    expect(mockSetInterfaceRadius).toHaveBeenCalledWith(0.75);
    expect(mockSetInterfaceDensity).toHaveBeenCalledWith('compact');
    expect(mockSetReducedMotion).toHaveBeenCalledWith(true);
    expect(mockSetWindowEffect).toHaveBeenCalledWith('mica');
    expect(mockSetLocale).toHaveBeenCalledWith('zh');
  });

  it('does not touch the store when backend and store agree', () => {
    renderHook(() => useAppearanceConfigSync(agreeingConfig));

    expect(mockSetTheme).not.toHaveBeenCalled();
    expect(mockSetAccentColor).not.toHaveBeenCalled();
    expect(mockSetLocale).not.toHaveBeenCalled();
    expect(mockConfigSet).not.toHaveBeenCalled();
  });

  it('seeds missing backend keys from the store on desktop instead of resetting the store', async () => {
    mockIsTauri.mockReturnValue(true);

    // Only theme present; the rest of the appearance keys are missing.
    renderHook(() => useAppearanceConfigSync({ 'appearance.theme': 'light' }));

    // Store values stay untouched…
    expect(mockSetAccentColor).not.toHaveBeenCalled();
    expect(mockSetInterfaceRadius).not.toHaveBeenCalled();
    expect(mockSetLocale).not.toHaveBeenCalled();

    // …and the backend is seeded from them.
    await Promise.resolve();
    expect(mockConfigSet).toHaveBeenCalledWith('appearance.accent_color', 'blue');
    expect(mockConfigSet).toHaveBeenCalledWith('appearance.interface_radius', '0.625');
    expect(mockConfigSet).toHaveBeenCalledWith('appearance.language', 'en');
    expect(mockConfigSet).toHaveBeenCalledTimes(7);
  });

  it('writes nothing to the backend in web mode even when keys are missing', () => {
    mockIsTauri.mockReturnValue(false);

    renderHook(() => useAppearanceConfigSync({ 'appearance.theme': 'light' }));

    expect(mockConfigSet).not.toHaveBeenCalled();
    expect(mockSetAccentColor).not.toHaveBeenCalled();
  });

  it('canonicalizes invalid backend values on desktop and warns', async () => {
    mockIsTauri.mockReturnValue(true);

    renderHook(() =>
      useAppearanceConfigSync({ ...agreeingConfig, 'appearance.theme': 'neon' }),
    );

    await Promise.resolve();
    // Invalid value normalizes to the default ('system') and is written back.
    expect(mockConfigSet).toHaveBeenCalledWith('appearance.theme', 'system');
    expect(mockSetTheme).toHaveBeenCalledWith('system');
    expect(toast.warning).toHaveBeenCalled();
  });

  it('warns about invalid values in web mode without writing back', () => {
    mockIsTauri.mockReturnValue(false);

    renderHook(() =>
      useAppearanceConfigSync({ ...agreeingConfig, 'appearance.theme': 'neon' }),
    );

    expect(mockConfigSet).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalled();
  });

  it('skips re-processing when the appearance snapshot is unchanged', () => {
    const { rerender } = renderHook(
      ({ config }: { config: Record<string, string> }) =>
        useAppearanceConfigSync(config),
      {
        initialProps: {
          config: { ...agreeingConfig, 'appearance.theme': 'dark' },
        },
      },
    );
    expect(mockSetTheme).toHaveBeenCalledTimes(1);

    // Same appearance values in a new object → dedupe ref short-circuits.
    rerender({ config: { ...agreeingConfig, 'appearance.theme': 'dark' } });
    expect(mockSetTheme).toHaveBeenCalledTimes(1);
  });
});
