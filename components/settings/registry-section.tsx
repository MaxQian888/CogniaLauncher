"use client";

import { Fragment } from "react";
import { Separator } from "@/components/ui/separator";
import { getSettingsBySection } from "@/lib/constants/settings-registry";
import type {
  SettingsDefaults,
  SettingsSection,
  TranslateFunction,
} from "@/types/settings";
import { SettingRow } from "./setting-row";

export interface RegistrySectionProps {
  /** Section whose auto-rendered rows are generated from the registry. */
  section: SettingsSection;
  localConfig: Record<string, string>;
  errors: Record<string, string | null>;
  onChange: (key: string, value: string) => void;
  /** Enables per-row reset-to-default affordances. */
  onResetToDefault?: (key: string) => void;
  /** Enables see-also navigation chips. */
  onNavigateRelated?: (key: string) => void;
  /** Runtime defaults overlay; rows fall back to registry defaultValue without it. */
  defaults?: SettingsDefaults;
  /** Saved baseline; enables per-row modified indicators when provided. */
  originalConfig?: Record<string, string>;
  disabled?: boolean;
  /** Escape hatch: extra content rendered directly after a specific row. */
  renderAfterRow?: (key: string) => React.ReactNode;
  /** Container class override (defaults to the standard section column). */
  className?: string;
  t: TranslateFunction;
}

/**
 * Renders every auto-rendered (render !== 'custom') setting of a section from
 * the registry, separated like the hand-written section layouts were. Rows
 * marked custom stay owned by their bespoke section components.
 */
export function RegistrySection({
  section,
  localConfig,
  errors,
  onChange,
  onResetToDefault,
  onNavigateRelated,
  defaults,
  originalConfig,
  disabled,
  renderAfterRow,
  className,
  t,
}: RegistrySectionProps) {
  const rows = getSettingsBySection(section).filter((s) => s.render !== "custom");

  return (
    <div className={className ?? "flex flex-col gap-1"}>
      {rows.map((def, index) => (
        <Fragment key={def.key}>
          {index > 0 ? <Separator /> : null}
          <SettingRow
            def={def}
            value={localConfig[def.key]}
            defaultValue={defaults?.get(def.key)}
            originalValue={
              originalConfig ? (originalConfig[def.key] ?? "") : undefined
            }
            error={errors[def.key]}
            disabled={disabled}
            onChange={onChange}
            onResetToDefault={onResetToDefault}
            onNavigateRelated={onNavigateRelated}
            t={t}
          />
          {renderAfterRow?.(def.key)}
        </Fragment>
      ))}
    </div>
  );
}
