"use client";

import { useMemo, useState } from "react";

import { useLocale } from "@/components/providers/locale-provider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { CondaEnvironmentPanel } from "./conda-environment-panel";
import { GoToolsPanel } from "./go-tools-panel";
import { RustToolchainPanel } from "./rust-toolchain-panel";

export type ToolchainKind = "rust" | "go" | "conda";

interface ToolchainPanelProps {
  envType: string;
  availableProviderIds: string[];
}

/**
 * Container that merges the previously parallel "Rust Toolchain", "Conda" and
 * "Go Tools" tabs into a single "Toolchain" entry, with a secondary
 * ToggleGroup when more than one toolchain is applicable for the current env.
 *
 * This keeps the top-level TabsList stable at 6 entries (regardless of envType)
 * while still allowing language-specific tooling to surface inline.
 */
export function ToolchainPanel({ envType, availableProviderIds }: ToolchainPanelProps) {
  const { t } = useLocale();

  const kinds = useMemo<ToolchainKind[]>(() => {
    const list: ToolchainKind[] = [];
    if (envType === "rust") list.push("rust");
    if (envType === "go") list.push("go");
    if (envType === "python" && availableProviderIds.includes("conda")) {
      list.push("conda");
    }
    return list;
  }, [envType, availableProviderIds]);

  const [active, setActive] = useState<ToolchainKind>(() => kinds[0] ?? "rust");

  if (kinds.length === 0) {
    return null;
  }

  const current = kinds.includes(active) ? active : kinds[0];

  return (
    <div className="space-y-4">
      {kinds.length > 1 && (
        <ToggleGroup
          type="single"
          value={current}
          onValueChange={(value) => value && setActive(value as ToolchainKind)}
          className="flex gap-1"
          aria-label={t("environments.detail.toolchainSelector")}
        >
          {kinds.map((kind) => (
            <ToggleGroupItem
              key={kind}
              value={kind}
              size="sm"
              className="h-8 text-xs px-3"
              data-testid={`toolchain-${kind}`}
            >
              {t(
                kind === "rust"
                  ? "environments.detail.toolchainRust"
                  : kind === "go"
                    ? "environments.detail.toolchainGo"
                    : "environments.detail.toolchainConda",
              )}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      {current === "rust" && <RustToolchainPanel />}
      {current === "go" && <GoToolsPanel />}
      {current === "conda" && <CondaEnvironmentPanel />}
    </div>
  );
}

/**
 * Public helper so the detail page can decide whether to render the Tab
 * trigger at all (keeps the TabsList stable at 5 or 6 entries).
 */
export function hasToolchainTab(envType: string, availableProviderIds: string[]): boolean {
  if (envType === "rust" || envType === "go") return true;
  if (envType === "python" && availableProviderIds.includes("conda")) return true;
  return false;
}
