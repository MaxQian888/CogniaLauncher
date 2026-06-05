import { reconcileAppearance, appearanceStoreValueAsString } from './appearance-reconcile';
import type { AppearanceStoreSnapshot } from './appearance-reconcile';

const storeSnapshot: AppearanceStoreSnapshot = {
  theme: 'dark',
  accentColor: 'purple',
  chartColorTheme: 'vibrant',
  interfaceRadius: 0.5,
  interfaceDensity: 'compact',
  reducedMotion: true,
  windowEffect: 'mica',
  locale: 'zh',
};

const fullBackendConfig: Record<string, string> = {
  'appearance.theme': 'light',
  'appearance.accent_color': 'blue',
  'appearance.chart_color_theme': 'default',
  'appearance.interface_radius': '0.625',
  'appearance.interface_density': 'comfortable',
  'appearance.reduced_motion': 'false',
  'appearance.window_effect': 'auto',
  'appearance.language': 'en',
};

describe('appearanceStoreValueAsString', () => {
  it('stringifies numeric and boolean fields', () => {
    expect(appearanceStoreValueAsString('interfaceRadius', storeSnapshot)).toBe('0.5');
    expect(appearanceStoreValueAsString('reducedMotion', storeSnapshot)).toBe('true');
    expect(appearanceStoreValueAsString('theme', storeSnapshot)).toBe('dark');
    expect(appearanceStoreValueAsString('language', storeSnapshot)).toBe('zh');
  });
});

describe('reconcileAppearance', () => {
  it('backend wins when keys are present and differ from the store (desktop)', () => {
    const result = reconcileAppearance(fullBackendConfig, storeSnapshot, true);

    expect(result.storeUpdates).toEqual({
      theme: 'light',
      accentColor: 'blue',
      chartColorTheme: 'default',
      interfaceRadius: 0.625,
      interfaceDensity: 'comfortable',
      reducedMotion: false,
      windowEffect: 'auto',
      locale: 'en',
    });
    expect(result.backendWrites).toEqual([]);
    expect(result.invalidKeys).toEqual([]);
  });

  it('produces no work when backend and store already agree', () => {
    const agreeing: Record<string, string> = {
      'appearance.theme': 'dark',
      'appearance.accent_color': 'purple',
      'appearance.chart_color_theme': 'vibrant',
      'appearance.interface_radius': '0.5',
      'appearance.interface_density': 'compact',
      'appearance.reduced_motion': 'true',
      'appearance.window_effect': 'mica',
      'appearance.language': 'zh',
    };
    const result = reconcileAppearance(agreeing, storeSnapshot, true);

    expect(result.storeUpdates).toEqual({});
    expect(result.backendWrites).toEqual([]);
    expect(result.invalidKeys).toEqual([]);
  });

  it('seeds missing backend keys from the store on desktop instead of resetting the store', () => {
    const partial: Record<string, string> = {
      'appearance.theme': 'dark',
      // every other appearance key missing — e.g. fresh or migrated config.toml
    };
    const result = reconcileAppearance(partial, storeSnapshot, true);

    // The store keeps the user's values…
    expect(result.storeUpdates).toEqual({});
    // …and the backend gets seeded with them.
    expect(result.backendWrites).toEqual(
      expect.arrayContaining([
        ['appearance.accent_color', 'purple'],
        ['appearance.chart_color_theme', 'vibrant'],
        ['appearance.interface_radius', '0.5'],
        ['appearance.interface_density', 'compact'],
        ['appearance.reduced_motion', 'true'],
        ['appearance.window_effect', 'mica'],
        ['appearance.language', 'zh'],
      ]),
    );
    expect(result.backendWrites).toHaveLength(7);
  });

  it('treats empty-string backend values as missing', () => {
    const result = reconcileAppearance(
      { ...fullBackendConfig, 'appearance.theme': '' },
      storeSnapshot,
      true,
    );
    expect(result.storeUpdates.theme).toBeUndefined();
    expect(result.backendWrites).toEqual([['appearance.theme', 'dark']]);
  });

  it('does not write to the backend in web mode (store stays the source of truth)', () => {
    const result = reconcileAppearance({ 'appearance.theme': 'dark' }, storeSnapshot, false);

    expect(result.storeUpdates).toEqual({});
    expect(result.backendWrites).toEqual([]);
  });

  it('still adopts present backend values in web mode', () => {
    const result = reconcileAppearance(
      { 'appearance.theme': 'light' },
      storeSnapshot,
      false,
    );
    expect(result.storeUpdates).toEqual({ theme: 'light' });
  });

  it('canonicalizes invalid backend values and reports them', () => {
    const result = reconcileAppearance(
      { ...fullBackendConfig, 'appearance.theme': 'neon' },
      storeSnapshot,
      true,
    );

    expect(result.invalidKeys).toContain('theme');
    // Invalid value normalizes to the default and is written back canonically.
    expect(result.backendWrites).toEqual(
      expect.arrayContaining([['appearance.theme', 'system']]),
    );
    expect(result.storeUpdates.theme).toBe('system');
  });

  it('does not canonicalize invalid values in web mode but still reports them', () => {
    const result = reconcileAppearance(
      { 'appearance.theme': 'neon' },
      storeSnapshot,
      false,
    );
    expect(result.invalidKeys).toContain('theme');
    expect(result.backendWrites).toEqual([]);
    expect(result.storeUpdates.theme).toBe('system');
  });
});
