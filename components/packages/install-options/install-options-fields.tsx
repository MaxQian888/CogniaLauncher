"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocale } from "@/components/providers/locale-provider";
import type { PackageInstallOptions } from "@/types/tauri";
import type { InstallOptionsFieldsProps } from "@/types/packages";

const SCOPE_VALUES = ["user", "machine", "project"] as const;
const UNSET = "__unset__";

function parseArgs(raw: string): string[] {
  return raw
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

type ArgsField =
  | "custom_args_install"
  | "custom_args_update"
  | "custom_args_uninstall";

/**
 * Shared field group for install options — used by both the package-override
 * and provider-defaults tabs of the install options dialog.
 *
 * Custom-args inputs keep their raw text locally (the parse→join roundtrip is
 * lossy for trailing spaces); consumers remount via `key` after async loads.
 */
export function InstallOptionsFields({
  value,
  onChange,
  showOverridesSwitch = false,
}: InstallOptionsFieldsProps) {
  const { t } = useLocale();

  const [argsText, setArgsText] = useState<Record<ArgsField, string>>(() => ({
    custom_args_install: (value.custom_args_install ?? []).join(" "),
    custom_args_update: (value.custom_args_update ?? []).join(" "),
    custom_args_uninstall: (value.custom_args_uninstall ?? []).join(" "),
  }));

  const patch = (partial: Partial<PackageInstallOptions>) =>
    onChange({ ...value, ...partial });

  const handleArgsChange = (field: ArgsField, raw: string) => {
    setArgsText((prev) => ({ ...prev, [field]: raw }));
    patch({ [field]: parseArgs(raw) });
  };

  return (
    <div className="flex flex-col gap-4" data-testid="install-options-fields">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="opt-version-preference">
            {t("packages.installOptionsVersionPreference")}
          </Label>
          <Input
            id="opt-version-preference"
            value={value.version_preference ?? ""}
            onChange={(e) =>
              patch({ version_preference: e.target.value.trim() || null })
            }
            placeholder={t("packages.installOptionsVersionPlaceholder")}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="opt-scope">{t("packages.installOptionsScope")}</Label>
          <Select
            value={value.scope ?? UNSET}
            onValueChange={(next) =>
              patch({ scope: next === UNSET ? null : next })
            }
          >
            <SelectTrigger id="opt-scope">
              <SelectValue
                placeholder={t("packages.installOptionsInherit")}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={UNSET}>
                {t("packages.installOptionsInherit")}
              </SelectItem>
              {SCOPE_VALUES.map((scope) => (
                <SelectItem key={scope} value={scope}>
                  {t(`packages.installOptionsScopeValue.${scope}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="opt-architecture">
            {t("packages.installOptionsArchitecture")}
          </Label>
          <Input
            id="opt-architecture"
            value={value.architecture ?? ""}
            onChange={(e) =>
              patch({ architecture: e.target.value.trim() || null })
            }
            placeholder="x64 / arm64"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="opt-location">
            {t("packages.installOptionsLocation")}
          </Label>
          <Input
            id="opt-location"
            value={value.custom_location ?? ""}
            onChange={(e) =>
              patch({ custom_location: e.target.value.trim() || null })
            }
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {(
          [
            ["custom_args_install", "installOptionsArgsInstall"],
            ["custom_args_update", "installOptionsArgsUpdate"],
            ["custom_args_uninstall", "installOptionsArgsUninstall"],
          ] as const
        ).map(([field, labelKey]) => (
          <div key={field} className="flex flex-col gap-1.5">
            <Label htmlFor={`opt-${field}`}>{t(`packages.${labelKey}`)}</Label>
            <Input
              id={`opt-${field}`}
              value={argsText[field]}
              onChange={(e) => handleArgsChange(field, e.target.value)}
              placeholder={t("packages.installOptionsArgsPlaceholder")}
              className="font-mono text-xs"
            />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2.5">
        {(
          [
            ["prerelease", "installOptionsPrerelease"],
            ["interactive", "installOptionsInteractive"],
            ["run_elevated", "installOptionsRunElevated"],
          ] as const
        ).map(([field, labelKey]) => (
          <div key={field} className="flex items-center justify-between">
            <Label htmlFor={`opt-${field}`} className="text-sm font-normal">
              {t(`packages.${labelKey}`)}
            </Label>
            <Switch
              id={`opt-${field}`}
              checked={value[field] === true}
              onCheckedChange={(checked) =>
                patch({ [field]: checked ? true : null })
              }
            />
          </div>
        ))}

        {showOverridesSwitch && (
          <div className="flex items-center justify-between border-t pt-2.5">
            <Label
              htmlFor="opt-overrides-defaults"
              className="text-sm font-normal"
            >
              {t("packages.installOptionsOverridesDefaults")}
            </Label>
            <Switch
              id="opt-overrides-defaults"
              checked={value.overrides_provider_defaults === true}
              onCheckedChange={(checked) =>
                patch({ overrides_provider_defaults: checked })
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
