"use client";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem as SelectOptionItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// Re-export validateField from its canonical location for backward compatibility
export { validateField } from "@/lib/constants/settings-validation";

export interface SettingItemProps {
  id: string;
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "number";
  min?: number;
  max?: number;
  placeholder?: string;
  error?: string | null;
  disabled?: boolean;
  originalValue?: string;
  highlightMatch?: boolean;
  modifiedLabel?: string;
}

export function SettingItem({
  id,
  label,
  description,
  value,
  onChange,
  type = "text",
  min,
  max,
  placeholder,
  error,
  disabled = false,
  originalValue,
  highlightMatch = false,
  modifiedLabel = "Modified",
}: SettingItemProps) {
  const descId = `${id}-desc`;
  const errorId = `${id}-error`;
  const isModified = originalValue !== undefined && value !== originalValue;

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-muted/30",
        highlightMatch && "bg-yellow-50 dark:bg-yellow-900/20",
      )}
    >
      <Field data-invalid={!!error || undefined} className="flex-1 gap-0.5">
        <FieldLabel htmlFor={id} className="text-sm font-medium flex items-center gap-2">
          {label}
          {isModified && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className="h-2 w-2 rounded-full bg-amber-500"
                  aria-label={modifiedLabel}
                />
              </TooltipTrigger>
              <TooltipContent side="top">{modifiedLabel}</TooltipContent>
            </Tooltip>
          )}
        </FieldLabel>
        <FieldDescription id={descId} className="text-xs">{description}</FieldDescription>
        {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      </Field>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={error ? `${descId} ${errorId}` : descId}
        aria-invalid={!!error}
        min={min}
        max={max}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          "w-48 shrink-0",
          error && "border-destructive",
          isModified && "border-amber-500",
        )}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// SwitchSettingItem — reusable Switch + Label + description row
// ---------------------------------------------------------------------------

export interface SwitchSettingItemProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  highlightMatch?: boolean;
  originalChecked?: boolean;
  modifiedLabel?: string;
}

export function SwitchSettingItem({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled = false,
  highlightMatch = false,
  originalChecked,
  modifiedLabel = "Modified",
}: SwitchSettingItemProps) {
  const descId = `${id}-desc`;
  const isModified = originalChecked !== undefined && checked !== originalChecked;

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-md px-2 py-2 transition-colors hover:bg-muted/30",
        highlightMatch && "bg-yellow-50 dark:bg-yellow-900/20",
      )}
    >
      <Field
        data-disabled={disabled || undefined}
        className="flex-1 gap-0.5"
      >
        <FieldLabel htmlFor={id} className="text-sm font-medium flex items-center gap-2">
          {label}
          {isModified && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className="h-2 w-2 rounded-full bg-amber-500"
                  aria-label={modifiedLabel}
                />
              </TooltipTrigger>
              <TooltipContent side="top">{modifiedLabel}</TooltipContent>
            </Tooltip>
          )}
        </FieldLabel>
        <FieldDescription id={descId} className="text-xs">{description}</FieldDescription>
      </Field>
      <Switch
        id={id}
        aria-describedby={descId}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className="shrink-0"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// SelectSettingItem — reusable Select + Label + description row
// ---------------------------------------------------------------------------

export interface SelectSettingItemOption {
  value: string;
  label: string;
}

export interface SelectSettingItemProps {
  id: string;
  label: string;
  description: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectSettingItemOption[];
  placeholder?: string;
  disabled?: boolean;
  triggerClassName?: string;
  highlightMatch?: boolean;
  originalValue?: string;
  modifiedLabel?: string;
}

export function SelectSettingItem({
  id,
  label,
  description,
  value,
  onValueChange,
  options,
  placeholder,
  disabled = false,
  triggerClassName,
  highlightMatch = false,
  originalValue,
  modifiedLabel = "Modified",
}: SelectSettingItemProps) {
  const descId = `${id}-desc`;
  const isModified = originalValue !== undefined && value !== originalValue;

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-md px-2 py-2 transition-colors hover:bg-muted/30",
        highlightMatch && "bg-yellow-50 dark:bg-yellow-900/20",
      )}
    >
      <Field
        data-disabled={disabled || undefined}
        className="flex-1 gap-0.5"
      >
        <FieldLabel htmlFor={id} className="text-sm font-medium flex items-center gap-2">
          {label}
          {isModified && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className="h-2 w-2 rounded-full bg-amber-500"
                  aria-label={modifiedLabel}
                />
              </TooltipTrigger>
              <TooltipContent side="top">{modifiedLabel}</TooltipContent>
            </Tooltip>
          )}
        </FieldLabel>
        <FieldDescription id={descId} className="text-xs">{description}</FieldDescription>
      </Field>
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger
          id={id}
          className={cn(
            "w-48 shrink-0",
            isModified && "border-amber-500",
            triggerClassName,
          )}
          aria-describedby={descId}
        >
          <SelectValue placeholder={placeholder || label} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectOptionItem key={option.value} value={option.value}>
              {option.label}
            </SelectOptionItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SliderSettingItem — reusable Slider + Label + description row
// ---------------------------------------------------------------------------

export interface SliderSettingItemProps {
  id: string;
  label: string;
  description: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  unit?: string;
  highlightMatch?: boolean;
}

export function SliderSettingItem({
  id,
  label,
  description,
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  unit,
  highlightMatch = false,
}: SliderSettingItemProps) {
  const descId = `${id}-desc`;

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-md px-2 py-2 transition-colors hover:bg-muted/30",
        highlightMatch && "bg-yellow-50 dark:bg-yellow-900/20",
      )}
    >
      <Field
        data-disabled={disabled || undefined}
        className="flex-1 gap-0.5"
      >
        <FieldLabel htmlFor={id} className="text-sm font-medium">{label}</FieldLabel>
        <FieldDescription id={descId} className="text-xs">{description}</FieldDescription>
      </Field>
      <div className="flex items-center gap-3 w-48 shrink-0">
        <Slider
          id={id}
          aria-describedby={descId}
          value={[value]}
          onValueChange={(v) => onValueChange(v[0])}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          className="flex-1"
        />
        <span className="text-sm text-muted-foreground tabular-nums w-12 text-right">
          {value}{unit}
        </span>
      </div>
    </div>
  );
}
