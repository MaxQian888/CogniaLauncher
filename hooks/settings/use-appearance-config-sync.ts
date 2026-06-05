'use client';

import { useEffect, useRef } from 'react';
import { useTheme } from 'next-themes';
import { useAppearanceStore } from '@/lib/stores/appearance';
import { useLocale } from '@/components/providers/locale-provider';
import { reconcileAppearance } from '@/lib/settings/appearance-reconcile';
import type { ThemeMode } from '@/lib/theme/types';
import { configSet, isTauri } from '@/lib/tauri';
import { toast } from 'sonner';

const INVALID_KEY_LABELS: Record<string, string> = {
  theme: 'settings.theme',
  accentColor: 'settings.accentColor',
  chartColorTheme: 'settings.chartColorTheme',
  interfaceRadius: 'settings.interfaceRadius',
  interfaceDensity: 'settings.interfaceDensity',
  reducedMotion: 'settings.reducedMotion',
  windowEffect: 'settings.windowEffect',
  language: 'settings.language',
};

/**
 * Startup/refresh reconciliation between the backend appearance config and
 * the local stores. Single-source-of-truth rules live in
 * lib/settings/appearance-reconcile.ts: desktop = backend wins, missing
 * backend keys are seeded from the store; web = store wins.
 */
export function useAppearanceConfigSync(config: Record<string, string>) {
  const { t, locale, setLocale } = useLocale();
  const { theme, setTheme } = useTheme();
  const {
    accentColor,
    setAccentColor,
    chartColorTheme,
    setChartColorTheme,
    interfaceRadius,
    setInterfaceRadius,
    interfaceDensity,
    setInterfaceDensity,
    reducedMotion,
    setReducedMotion,
    windowEffect,
    setWindowEffect,
  } = useAppearanceStore();
  const appearanceConfigRef = useRef<string>('');

  useEffect(() => {
    if (!config || Object.keys(config).length === 0) return;

    const appearanceSnapshot = JSON.stringify({
      theme: config['appearance.theme'],
      accentColor: config['appearance.accent_color'],
      chartColorTheme: config['appearance.chart_color_theme'],
      interfaceRadius: config['appearance.interface_radius'],
      interfaceDensity: config['appearance.interface_density'],
      reducedMotion: config['appearance.reduced_motion'],
      windowEffect: config['appearance.window_effect'],
      language: config['appearance.language'],
    });

    if (appearanceSnapshot === appearanceConfigRef.current) return;

    const result = reconcileAppearance(
      config,
      {
        theme: (theme ?? 'system') as ThemeMode,
        accentColor,
        chartColorTheme,
        interfaceRadius,
        interfaceDensity,
        reducedMotion,
        windowEffect,
        locale,
      },
      isTauri(),
    );

    const { storeUpdates } = result;
    if (storeUpdates.theme !== undefined) setTheme(storeUpdates.theme);
    if (storeUpdates.accentColor !== undefined) setAccentColor(storeUpdates.accentColor);
    if (storeUpdates.chartColorTheme !== undefined) {
      setChartColorTheme(storeUpdates.chartColorTheme);
    }
    if (storeUpdates.interfaceRadius !== undefined) {
      setInterfaceRadius(storeUpdates.interfaceRadius);
    }
    if (storeUpdates.interfaceDensity !== undefined) {
      setInterfaceDensity(storeUpdates.interfaceDensity);
    }
    if (storeUpdates.reducedMotion !== undefined) {
      setReducedMotion(storeUpdates.reducedMotion);
    }
    if (storeUpdates.windowEffect !== undefined) setWindowEffect(storeUpdates.windowEffect);
    if (storeUpdates.locale !== undefined) setLocale(storeUpdates.locale);

    if (result.backendWrites.length > 0) {
      void Promise.all(
        result.backendWrites.map(([path, value]) => configSet(path, value)),
      ).catch((err) => {
        console.error('Failed to sync appearance values to backend:', err);
      });
    }

    if (result.invalidKeys.length > 0) {
      const fieldLabels = result.invalidKeys
        .map((key) => t(INVALID_KEY_LABELS[key] ?? key))
        .join(', ');
      toast.warning(t('settings.appearanceConfigInvalid', { fields: fieldLabels }));
    }

    appearanceConfigRef.current = appearanceSnapshot;
  }, [config, theme, accentColor, chartColorTheme, interfaceRadius, interfaceDensity, reducedMotion, windowEffect, locale, setTheme, setAccentColor, setChartColorTheme, setInterfaceRadius, setInterfaceDensity, setReducedMotion, setWindowEffect, setLocale, t]);
}
