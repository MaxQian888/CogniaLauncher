"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SETTINGS_REGISTRY } from "@/lib/constants/settings-registry";
import type { SettingDefinition, TranslateFunction } from "@/types/settings";
import {
  SettingItem,
  SwitchSettingItem,
  SelectSettingItem,
} from "./setting-item";

/**
 * Parse a config string into a switch state, preserving the legacy component
 * semantics exactly: default-on switches rendered `value !== "false"`,
 * default-off switches rendered `value === "true"`.
 */
export function parseSwitchValue(
  value: string | undefined,
  defaultValue: string | undefined,
): boolean {
  const defaultOn = defaultValue === "true";
  if (value === undefined || value === "") return defaultOn;
  return defaultOn ? value !== "false" : value === "true";
}

export interface SettingRowProps {
  /** Registry definition driving the control type and metadata. */
  def: SettingDefinition;
  /** Raw draft value (localConfig[def.key]); undefined/empty falls back to the default. */
  value: string | undefined;
  /** Effective default from the runtime overlay; falls back to def.defaultValue. */
  defaultValue?: string;
  /** Saved baseline value, normalized by the caller; undefined disables the modified dot. */
  originalValue?: string;
  error?: string | null;
  disabled?: boolean;
  highlightMatch?: boolean;
  onChange: (key: string, value: string) => void;
  /** Enables the per-row reset-to-default affordance. */
  onResetToDefault?: (key: string) => void;
  /** Enables see-also navigation chips for def.relatedKeys. */
  onNavigateRelated?: (key: string) => void;
  t: TranslateFunction;
}

/** Resolve a default value for display; selects translate their option label. */
function formatDefaultForDisplay(
  def: SettingDefinition,
  defaultValue: string,
  t: TranslateFunction,
): string {
  if (def.type === "select") {
    const option = def.options?.find((o) => o.value === defaultValue);
    if (option) return t(option.labelKey);
  }
  return defaultValue;
}

/**
 * Generic registry-driven settings row: maps SettingDefinition.type onto the
 * existing setting-item primitives and adds the per-setting modified
 * indicator, reset-to-default affordance, inline default display and
 * see-also navigation chips in one place.
 *
 * Definitions marked render: 'custom' are owned by bespoke section UIs and
 * render nothing here.
 */
export function SettingRow({
  def,
  value,
  defaultValue,
  originalValue,
  error,
  disabled = false,
  highlightMatch = false,
  onChange,
  onResetToDefault,
  onNavigateRelated,
  t,
}: SettingRowProps) {
  if (def.render === "custom") return null;

  const effectiveDefault = defaultValue ?? def.defaultValue;
  const id = def.focusId ?? def.key.replace(/\./g, "-");
  const label = t(def.labelKey);
  const description = t(def.descKey);
  const modifiedLabel = t("settings.modified");

  // Legacy `localConfig[key] || default` semantics: empty string falls back too.
  const effectiveValue = value || effectiveDefault || "";
  const normalizedOriginal =
    originalValue === undefined ? undefined : originalValue || effectiveDefault || "";

  let control: React.ReactNode;
  let differsFromDefault: boolean;

  switch (def.type) {
    case "switch": {
      const checked = parseSwitchValue(value, effectiveDefault);
      const originalChecked =
        originalValue === undefined
          ? undefined
          : parseSwitchValue(originalValue, effectiveDefault);
      differsFromDefault =
        effectiveDefault !== undefined &&
        checked !== parseSwitchValue(undefined, effectiveDefault);
      control = (
        <SwitchSettingItem
          id={id}
          label={label}
          description={description}
          checked={checked}
          onCheckedChange={(next) => onChange(def.key, next.toString())}
          disabled={disabled}
          highlightMatch={highlightMatch}
          originalChecked={originalChecked}
          modifiedLabel={modifiedLabel}
        />
      );
      break;
    }
    case "select": {
      differsFromDefault =
        effectiveDefault !== undefined && effectiveValue !== effectiveDefault;
      control = (
        <SelectSettingItem
          id={id}
          label={label}
          description={description}
          value={effectiveValue}
          onValueChange={(next) => onChange(def.key, next)}
          options={(def.options ?? []).map((option) => ({
            value: option.value,
            label: t(option.labelKey),
          }))}
          placeholder={label}
          disabled={disabled}
          highlightMatch={highlightMatch}
          originalValue={normalizedOriginal}
          modifiedLabel={modifiedLabel}
        />
      );
      break;
    }
    default: {
      differsFromDefault =
        effectiveDefault !== undefined && effectiveValue !== effectiveDefault;
      control = (
        <SettingItem
          id={id}
          label={label}
          description={description}
          value={effectiveValue}
          onChange={(next) => onChange(def.key, next)}
          type={def.inputType ?? "text"}
          min={def.validation?.min}
          max={def.validation?.max}
          placeholder={def.placeholder}
          error={error}
          disabled={disabled}
          highlightMatch={highlightMatch}
          originalValue={normalizedOriginal}
          modifiedLabel={modifiedLabel}
        />
      );
    }
  }

  const showReset = Boolean(onResetToDefault) && differsFromDefault;
  const showDefaultHint =
    def.type !== "switch" &&
    differsFromDefault &&
    effectiveDefault !== undefined &&
    effectiveDefault !== "";
  const relatedDefs = (def.relatedKeys ?? [])
    .map((key) => SETTINGS_REGISTRY.find((s) => s.key === key))
    .filter((target): target is SettingDefinition => target !== undefined);
  const showRelated = relatedDefs.length > 0 && Boolean(onNavigateRelated);

  return (
    <div data-setting-key={def.key}>
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">{control}</div>
        {onResetToDefault ? (
          <div className="flex w-7 shrink-0 justify-center">
            {showReset ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    aria-label={t("settings.resetToDefault")}
                    onClick={() => onResetToDefault(def.key)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {t("settings.resetToDefault")}
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        ) : null}
      </div>
      {showDefaultHint || showRelated ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 pb-1.5">
          {showDefaultHint ? (
            <span className="text-xs text-muted-foreground">
              {t("settings.defaultLabel", {
                value: formatDefaultForDisplay(def, effectiveDefault, t),
              })}
            </span>
          ) : null}
          {showRelated ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground">
                {t("settings.seeAlso")}
              </span>
              {relatedDefs.map((target) => (
                <Button
                  key={target.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-5 rounded-full px-2 text-xs font-normal"
                  onClick={() => onNavigateRelated?.(target.key)}
                >
                  {t(target.labelKey)}
                </Button>
              ))}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
