"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, Loader2, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useSpecResolver } from "@/hooks/environments/use-spec-resolver";
import type { ResolvedVersion } from "@/lib/tauri";

interface SmartVersionInputProps {
  envType: string;
  providerId?: string;
  value: string;
  onChange: (value: string) => void;
  /** Fired whenever the live resolution changes (null while typing/unresolved). */
  onResolved?: (resolved: ResolvedVersion | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  t: (key: string, params?: Record<string, string | number>) => string;
}

/**
 * Version input with live spec resolution preview: fuzzy prefixes ("20"),
 * aliases (lts/latest/stable, lts-iron), and semver ranges (^18, >=1.70)
 * resolve to a concrete version as the user types.
 */
export function SmartVersionInput({
  envType,
  providerId,
  value,
  onChange,
  onResolved,
  placeholder,
  disabled,
  className,
  id,
  t,
}: SmartVersionInputProps) {
  const { resolved, resolving } = useSpecResolver(envType, value, providerId);

  // Latest-ref pattern: notify on resolution change without re-running the
  // effect when the callback identity changes.
  const onResolvedRef = useRef(onResolved);
  useEffect(() => {
    onResolvedRef.current = onResolved;
  });
  useEffect(() => {
    onResolvedRef.current?.(resolved?.satisfiable ? resolved : null);
  }, [resolved]);

  const trimmed = value.trim();
  const showPreview =
    trimmed.length > 0 && resolved !== null && resolved.input === trimmed;
  const isExactEcho =
    showPreview && resolved.satisfiable && resolved.version === trimmed;

  return (
    <div className={cn("space-y-1", className)}>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t("environments.spec.placeholder")}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
      />
      {trimmed.length > 0 && (
        <div
          className="flex items-center gap-1.5 min-h-5 text-xs"
          aria-live="polite"
        >
          {resolving ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
              <span className="text-muted-foreground">
                {t("environments.spec.resolving")}
              </span>
            </>
          ) : showPreview && resolved.satisfiable && !isExactEcho ? (
            <>
              <span className="font-mono text-muted-foreground">{trimmed}</span>
              <ArrowRight className="h-3 w-3 text-muted-foreground" />
              <span className="font-mono font-medium text-foreground">
                {resolved.version}
              </span>
              {resolved.candidates.length > 0 && (
                <span className="text-muted-foreground">
                  {t("environments.spec.candidates", {
                    count: resolved.candidates.length,
                  })}
                </span>
              )}
            </>
          ) : showPreview && !resolved.satisfiable ? (
            <>
              <TriangleAlert className="h-3 w-3 text-amber-500" />
              <span className="text-amber-600 dark:text-amber-400">
                {resolved.message ?? t("environments.spec.noMatch")}
              </span>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
