export { SettingItem, validateField, SwitchSettingItem, SelectSettingItem, SliderSettingItem } from "./setting-item";
export type { SwitchSettingItemProps, SelectSettingItemProps, SelectSettingItemOption, SliderSettingItemProps } from "./setting-item";
export { SettingRow, parseSwitchValue } from "./setting-row";
export type { SettingRowProps } from "./setting-row";
export { RegistrySection } from "./registry-section";
export type { RegistrySectionProps } from "./registry-section";
export { GeneralSettings } from "./general-settings";
export { NetworkSettings } from "./network-settings";
export { SecuritySettings } from "./security-settings";
export { MirrorsSettings } from "./mirrors-settings";
export { AppearanceSettings } from "./appearance-settings";
export { AppearanceWorkbench } from "./appearance-workbench";
export { UpdateSettings } from "./update-settings";
export { TraySettings } from "./tray-settings";
export { EnvVarSettings } from "./envvar-settings";
export { SidebarOrderCustomizer } from "./sidebar-order-customizer";
export { PathsSettings } from "./paths-settings";
export { ProviderSettings } from "./provider-settings";
export { BackupPolicySettings } from "./backup-policy-settings";
export { BackupSettings } from "./backup-settings";
export { StartupSettings } from "./startup-settings";
export { ShortcutSettings } from "./shortcut-settings";
export { SystemInfo } from "./system-info";
export { SettingsSkeleton } from "./settings-skeleton";
export { AccentColorPicker } from "./accent-color-picker";
export { SettingsSearch } from "./settings-search";
export { SettingsNav } from "./settings-nav";
export { CollapsibleSection } from "./collapsible-section";
export { SettingsActionBar } from "./settings-action-bar";
export { SettingsOnboardingBanner } from "./settings-onboarding-banner";
export { SettingsShortcutsHelpDialog } from "./settings-shortcuts-help-dialog";
export { SettingsConflictDialog } from "./settings-conflict-dialog";
export type { SettingsConflictDialogProps } from "./settings-conflict-dialog";
export { SECTION_ICONS } from "@/lib/constants/settings-registry";
export type { TranslateFunction } from "@/types/settings";

// Section subcomponents (Phase 1 refactor) — each wraps a CollapsibleSection
// with metadata sourced from the registry. See components/settings/sections/.
export {
  SectionWrapper,
  GeneralSection,
  NetworkSection,
  SecuritySection,
  MirrorsSection,
  AppearanceSection,
  ShortcutsSection,
  UpdatesSection,
  TraySection,
  EnvVarSection,
  PathsSection,
  StartupSection,
  BackupSection,
  ProviderDeepLinkSection,
  SystemInfoDeepLinkSection,
  OnboardingSection,
} from "./sections";
export type {
  SectionChromeProps,
  ConfigBackedSectionProps,
} from "./sections";
