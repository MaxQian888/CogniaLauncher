"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { ChevronDown } from "lucide-react";
import { SettingItem, SwitchSettingItem } from "./setting-item";
import { MIRROR_PRESETS, type MirrorPresetKey } from "@/lib/constants/mirrors";
import { RegistrySection } from "./registry-section";
import type { SettingsDefaults } from "@/types/settings";

interface MirrorsSettingsProps {
  localConfig: Record<string, string>;
  errors: Record<string, string | null>;
  onValueChange: (key: string, value: string) => void;
  t: (key: string) => string;
  originalConfig?: Record<string, string>;
  defaults?: SettingsDefaults;
  onResetToDefault?: (key: string) => void;
  onNavigateRelated?: (key: string) => void;
}

export function MirrorsSettings({
  localConfig,
  errors,
  onValueChange,
  t,
  originalConfig,
  defaults,
  onResetToDefault,
  onNavigateRelated,
}: MirrorsSettingsProps) {
  const applyPreset = (presetKey: MirrorPresetKey) => {
    const preset = MIRROR_PRESETS[presetKey];
    onValueChange("mirrors.npm", preset.npm);
    onValueChange("mirrors.pypi", preset.pypi);
    onValueChange("mirrors.crates", preset.crates);
    onValueChange("mirrors.go", preset.go);
  };

  const renderAdvancedOptions = (key: string) => {
    const enabledKey = `${key}.enabled`;
    const priorityKey = `${key}.priority`;
    const verifyKey = `${key}.verify_ssl`;

    return (
      <div className="grid gap-4 md:grid-cols-3 py-2">
        <SwitchSettingItem
          id={`${key}-enabled`}
          label={t("settings.mirrorEnabled")}
          description={t("settings.mirrorEnabledDesc")}
          checked={localConfig[enabledKey] !== "false"}
          onCheckedChange={(checked) =>
            onValueChange(enabledKey, checked.toString())
          }
        />
        <SettingItem
          id={`${key}-priority`}
          label={t("settings.mirrorPriority")}
          description={t("settings.mirrorPriorityDesc")}
          value={localConfig[priorityKey] || "0"}
          onChange={(v) => onValueChange(priorityKey, v)}
          type="number"
        />
        <SwitchSettingItem
          id={`${key}-verify`}
          label={t("settings.mirrorVerifySsl")}
          description={t("settings.mirrorVerifySslDesc")}
          checked={localConfig[verifyKey] !== "false"}
          onCheckedChange={(checked) =>
            onValueChange(verifyKey, checked.toString())
          }
        />
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="mb-3 flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                {t("settings.mirrorPresets")}
                <ChevronDown className="ml-2 h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>
                {t("settings.selectPreset")}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {Object.entries(MIRROR_PRESETS).map(([key, preset]) => (
                <DropdownMenuItem
                  key={key}
                  onClick={() => applyPreset(key as MirrorPresetKey)}
                >
                  {t(preset.labelKey)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
      </div>
      <RegistrySection
        section="mirrors"
        localConfig={localConfig}
        errors={errors}
        onChange={onValueChange}
        originalConfig={originalConfig}
        defaults={defaults}
        onResetToDefault={onResetToDefault}
        onNavigateRelated={onNavigateRelated}
        renderAfterRow={renderAdvancedOptions}
        t={t}
      />
    </div>
  );
}
