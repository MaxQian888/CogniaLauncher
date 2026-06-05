"use client";

import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FilterChipProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testid?: string;
  showCloseIconWhenActive?: boolean;
  className?: string;
  disabled?: boolean;
  title?: string;
}

export function FilterChip({
  active,
  onClick,
  children,
  testid,
  showCloseIconWhenActive = false,
  className,
  disabled,
  title,
}: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      data-testid={testid}
      data-active={active}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-50",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-card text-foreground hover:bg-accent/40",
        className,
      )}
    >
      {children}
      {active && showCloseIconWhenActive ? (
        <X className="h-3 w-3 opacity-70" aria-hidden="true" />
      ) : null}
    </button>
  );
}
