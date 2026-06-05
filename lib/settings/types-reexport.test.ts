/**
 * Guards the Step-1 type centralization: settings-domain types are defined in
 * types/settings.ts and re-exported from their original locations so existing
 * imports keep working. Type-only assertions execute through the re-export
 * chain at compile time; the runtime assertions exercise the modules.
 */
import type {
  AppSettings as CanonicalAppSettings,
  AppSettingsDraftDiff,
  ConfigBackedSectionProps as CanonicalConfigBackedSectionProps,
  SectionChromeProps as CanonicalSectionChromeProps,
  SectionDefinition as CanonicalSectionDefinition,
  SettingDefinition as CanonicalSettingDefinition,
  SettingsSection as CanonicalSettingsSection,
  UpdateSourceMode as CanonicalUpdateSourceMode,
} from "@/types/settings";
import type {
  SettingDefinition as RegistrySettingDefinition,
  SectionDefinition as RegistrySectionDefinition,
  SettingsSection as RegistrySettingsSection,
} from "@/lib/constants/settings-registry";
import type {
  AppSettings as StoreAppSettings,
  UpdateSourceMode as StoreUpdateSourceMode,
} from "@/lib/stores/settings";
import type {
  SectionChromeProps as SectionsSectionChromeProps,
  ConfigBackedSectionProps as SectionsConfigBackedSectionProps,
} from "@/components/settings/sections/types";
import { SETTINGS_REGISTRY, SETTINGS_SECTIONS } from "@/lib/constants/settings-registry";
import { DEFAULT_APP_SETTINGS } from "@/lib/stores/settings";

/** Compile-time mutual assignability check. */
type Expect<T extends true> = T;
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

// Registry types round-trip through the re-export shim unchanged.
type _settingDef = Expect<Equal<CanonicalSettingDefinition, RegistrySettingDefinition>>;
type _sectionDef = Expect<Equal<CanonicalSectionDefinition, RegistrySectionDefinition>>;
type _section = Expect<Equal<CanonicalSettingsSection, RegistrySettingsSection>>;

// Store types round-trip.
type _appSettings = Expect<Equal<CanonicalAppSettings, StoreAppSettings>>;
type _sourceMode = Expect<Equal<CanonicalUpdateSourceMode, StoreUpdateSourceMode>>;

// Section prop contracts round-trip.
type _chrome = Expect<Equal<CanonicalSectionChromeProps, SectionsSectionChromeProps>>;
type _configBacked = Expect<
  Equal<CanonicalConfigBackedSectionProps, SectionsConfigBackedSectionProps>
>;

describe("settings type centralization", () => {
  it("registry values satisfy the canonical types", () => {
    const first: CanonicalSettingDefinition = SETTINGS_REGISTRY[0];
    expect(first.key).toEqual(expect.any(String));
    expect(first.section).toEqual(expect.any(String));

    const section: CanonicalSectionDefinition = SETTINGS_SECTIONS[0];
    expect(section.id).toEqual(expect.any(String));
  });

  it("store defaults satisfy the canonical AppSettings type", () => {
    const settings: CanonicalAppSettings = DEFAULT_APP_SETTINGS;
    expect(typeof settings.checkUpdatesOnStart).toBe("boolean");
    expect(Array.isArray(settings.sidebarItemOrder)).toBe(true);
  });

  it("draft diff shape references canonical keys", () => {
    const diff: AppSettingsDraftDiff = {
      appKey: "checkUpdatesOnStart",
      configKey: "updates.check_on_start",
      value: "true",
      section: "updates",
    };
    expect(diff.appKey).toBe("checkUpdatesOnStart");
  });
});
