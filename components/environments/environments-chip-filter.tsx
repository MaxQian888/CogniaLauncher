"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";

export type EnvironmentChipKey =
  | "all"
  | "installed"
  | "notInstalled"
  | "hasUpdates"
  | "projectDetected";

const CHIP_ORDER: EnvironmentChipKey[] = [
  "all",
  "installed",
  "notInstalled",
  "hasUpdates",
  "projectDetected",
];

const CHIP_LABEL_KEY: Record<EnvironmentChipKey, string> = {
  all: "environments.chipFilter.all",
  installed: "environments.chipFilter.installed",
  notInstalled: "environments.chipFilter.notInstalled",
  hasUpdates: "environments.chipFilter.hasUpdates",
  projectDetected: "environments.chipFilter.projectDetected",
};

export interface EnvironmentsChipFilterProps {
  value: EnvironmentChipKey;
  onChange: (next: EnvironmentChipKey) => void;
  counts?: Partial<Record<EnvironmentChipKey, number>>;
  className?: string;
}

export function EnvironmentsChipFilter({
  value,
  onChange,
  counts,
  className,
}: EnvironmentsChipFilterProps) {
  const { t } = useLocale();
  const hasNonDefault = value !== "all";

  return (
    <div
      className={cn("flex flex-wrap items-center gap-1.5", className)}
      data-testid="environments-chip-filter"
    >
      {CHIP_ORDER.map((key) => {
        const count = counts?.[key];
        return (
          <FilterChip
            key={key}
            testid={`environments-chip-${key}`}
            active={value === key}
            onClick={() => onChange(key)}
          >
            {t(CHIP_LABEL_KEY[key])}
            {typeof count === "number" && key !== "all" && (
              <span className="ml-1 text-[10px] opacity-70 tabular-nums">
                {count}
              </span>
            )}
          </FilterChip>
        );
      })}

      {hasNonDefault && (
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 text-xs text-muted-foreground"
          onClick={() => onChange("all")}
          data-testid="environments-chip-clear"
        >
          <X className="h-3 w-3 mr-1" />
          {t("environments.chipFilter.clearAll")}
        </Button>
      )}
    </div>
  );
}
