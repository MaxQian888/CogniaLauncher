"use client";

import type { ReactNode } from "react";
import { AppearanceWorkbench } from "@/components/settings/appearance-workbench";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { SidebarOrderCustomizer } from "@/components/settings/sidebar-order-customizer";
import { Separator } from "@/components/ui/separator";
import type {
  AccentColor,
  AppearancePreset,
} from "@/lib/stores/appearance";
import type {
  ChartColorTheme,
  InterfaceDensity,
  InterfaceRadius,
  WindowEffect,
} from "@/lib/theme/types";
import type { WindowEffectRuntimeState } from "@/lib/theme/window-effects";
import type {
  PrimarySidebarItemId,
  SecondarySidebarItemId,
} from "@/lib/sidebar/order";
import { SectionWrapper } from "./section-wrapper";
import type { SectionChromeProps } from "./types";

interface AppearanceSectionProps extends SectionChromeProps {
  // Workbench props
  presets: AppearancePreset[];
  activePresetId: string;
  hasAppearanceChanges: boolean;
  onSelectPreset: (id: string) => void;
  onApplyPreset: (id: string) => void;
  onSavePreset: (name: string) => void;
  onRenamePreset: (id: string, name: string) => void;
  onDeletePreset: (id: string) => void;
  onResetAppearance: () => void;
  // AppearanceSettings props
  theme: string | undefined;
  setTheme: (value: string) => void;
  locale: string;
  setLocale: (value: "en" | "zh") => void;
  accentColor: AccentColor;
  setAccentColor: (color: AccentColor) => void;
  chartColorTheme: ChartColorTheme;
  setChartColorTheme: (theme: string) => void;
  interfaceRadius: InterfaceRadius;
  setInterfaceRadius: (radius: InterfaceRadius) => void;
  interfaceDensity: InterfaceDensity;
  setInterfaceDensity: (density: InterfaceDensity) => void;
  reducedMotion: boolean;
  setReducedMotion: (reduced: boolean) => void;
  windowEffect: WindowEffect;
  setWindowEffect: (effect: string) => void;
  windowEffectRuntime: WindowEffectRuntimeState;
  // Sidebar customizer
  primarySidebarOrder: PrimarySidebarItemId[];
  secondarySidebarOrder: SecondarySidebarItemId[];
  onMovePrimary: (id: PrimarySidebarItemId, direction: "up" | "down") => void;
  onMoveSecondary: (
    id: SecondarySidebarItemId,
    direction: "up" | "down",
  ) => void;
  onResetSidebarOrder: () => void;
  /** Optional extension slot. */
  extraChildren?: ReactNode;
}

export function AppearanceSection({
  presets,
  activePresetId,
  hasAppearanceChanges,
  onSelectPreset,
  onApplyPreset,
  onSavePreset,
  onRenamePreset,
  onDeletePreset,
  onResetAppearance,
  theme,
  setTheme,
  locale,
  setLocale,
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
  windowEffectRuntime,
  primarySidebarOrder,
  secondarySidebarOrder,
  onMovePrimary,
  onMoveSecondary,
  onResetSidebarOrder,
  extraChildren,
  ...chrome
}: AppearanceSectionProps) {
  return (
    <SectionWrapper id="appearance" {...chrome}>
      <AppearanceWorkbench
        presets={presets}
        activePresetId={activePresetId}
        hasAppearanceChanges={hasAppearanceChanges}
        onSelectPreset={onSelectPreset}
        onApplyPreset={onApplyPreset}
        onSavePreset={onSavePreset}
        onRenamePreset={onRenamePreset}
        onDeletePreset={onDeletePreset}
        onResetAppearance={onResetAppearance}
        t={chrome.t}
      >
        <AppearanceSettings
          theme={theme}
          setTheme={setTheme}
          locale={locale}
          setLocale={setLocale}
          accentColor={accentColor}
          setAccentColor={setAccentColor}
          chartColorTheme={chartColorTheme}
          setChartColorTheme={setChartColorTheme}
          interfaceRadius={interfaceRadius}
          setInterfaceRadius={setInterfaceRadius}
          interfaceDensity={interfaceDensity}
          setInterfaceDensity={setInterfaceDensity}
          reducedMotion={reducedMotion}
          setReducedMotion={setReducedMotion}
          windowEffect={windowEffect}
          setWindowEffect={setWindowEffect}
          windowEffectRuntime={windowEffectRuntime}
          t={chrome.t}
        />
        <Separator />
        <SidebarOrderCustomizer
          t={chrome.t}
          primaryOrder={primarySidebarOrder}
          secondaryOrder={secondarySidebarOrder}
          onMovePrimary={onMovePrimary}
          onMoveSecondary={onMoveSecondary}
          onReset={onResetSidebarOrder}
        />
        {extraChildren}
      </AppearanceWorkbench>
    </SectionWrapper>
  );
}
