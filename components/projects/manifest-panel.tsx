"use client";

import { useState, useCallback } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Play, Loader2, FileText, Variable } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { ManifestTrustDialog } from "@/components/packages/manifest/manifest-trust-dialog";
import { ManifestApplyResult } from "./manifest-apply-result";
import { ProjectEnvEditor } from "./project-env-editor";
import {
  MANIFEST_ENV_FILES_KEY,
  MANIFEST_ENV_VENV_KEY,
  MANIFEST_ENV_PATH_KEY,
  type ManifestApplyReport,
  type ManifestDocument,
  type ManifestEnvironmentSpec,
  type ManifestTrustPrompt,
} from "@/types/manifest";

interface ManifestPanelProps {
  manifest: ManifestDocument | null;
  /** Profile-aware apply; resolves to the apply report (or null on error). */
  onApply: () => Promise<ManifestApplyReport | null>;
  /** Persist an edited `[env]` block. When omitted, `[env]` is read-only. */
  onSaveEnv?: (
    vars: Record<string, string>,
    unset: string[],
    files: string[],
    pathAdd: string[],
  ) => Promise<unknown>;
}

function specVersion(
  spec: ManifestEnvironmentSpec | string,
): { version: string; provider: string | null } {
  if (typeof spec === "string") return { version: spec, provider: null };
  return { version: spec.version, provider: spec.provider ?? null };
}

/**
 * Parsed `[environments]` table from a project's cognia.toml with an Apply
 * button. When the apply report needs hook trust, the trust dialog is shown;
 * confirming it re-applies (the backend grants trust as part of project apply).
 */
export function ManifestPanel({
  manifest,
  onApply,
  onSaveEnv,
}: ManifestPanelProps) {
  const { t } = useLocale();
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<ManifestApplyReport | null>(null);
  const [trustPrompt, setTrustPrompt] = useState<ManifestTrustPrompt | null>(
    null,
  );

  const runApply = useCallback(async () => {
    setApplying(true);
    setResult(null);
    try {
      const report = await onApply();
      if (report?.trust_required) {
        setTrustPrompt(report.trust_required);
        return;
      }
      setResult(report);
    } finally {
      setApplying(false);
    }
  }, [onApply]);

  const confirmTrust = useCallback(async () => {
    setTrustPrompt(null);
    await runApply();
  }, [runApply]);

  const envEntries = manifest
    ? Object.entries(manifest.environments)
    : [];

  // Split the [env] block into static vars vs the reserved _files / _path keys.
  const envBlock = manifest?.env ?? {};
  const staticVars = Object.entries(envBlock).filter(
    ([key, value]) =>
      key !== MANIFEST_ENV_FILES_KEY &&
      key !== MANIFEST_ENV_PATH_KEY &&
      typeof value === "string",
  ) as [string, string][];
  // Explicit unsets are encoded as `KEY = false` (boolean).
  const unsetVars = Object.entries(envBlock)
    .filter(
      ([key, value]) =>
        key !== MANIFEST_ENV_FILES_KEY &&
        key !== MANIFEST_ENV_PATH_KEY &&
        value === false,
    )
    .map(([key]) => key);
  const dotenvFiles = Array.isArray(envBlock[MANIFEST_ENV_FILES_KEY])
    ? (envBlock[MANIFEST_ENV_FILES_KEY] as string[])
    : [];
  const pathAdditions = Array.isArray(envBlock[MANIFEST_ENV_PATH_KEY])
    ? (envBlock[MANIFEST_ENV_PATH_KEY] as string[])
    : [];
  // `_venv`: string shorthand or table — render a human chip either way.
  const venvRaw = envBlock[MANIFEST_ENV_VENV_KEY];
  const venvChip = (() => {
    if (typeof venvRaw === "string") return venvRaw;
    if (venvRaw && typeof venvRaw === "object" && !Array.isArray(venvRaw)) {
      const venv = venvRaw as import("@/types/manifest").ManifestVenvConfig;
      const details = [
        venv.create ? "create" : null,
        venv.python ? `python ${venv.python}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      return details ? `${venv.path ?? ".venv"} (${details})` : (venv.path ?? ".venv");
    }
    return null;
  })();
  const hasEnvBlock =
    staticVars.length > 0 ||
    unsetVars.length > 0 ||
    dotenvFiles.length > 0 ||
    pathAdditions.length > 0;

  return (
    <Card data-testid="manifest-panel">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <FileText className="h-4 w-4" />
          {t("projects.manifest.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {envEntries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("projects.manifest.empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("projects.manifest.envType")}</TableHead>
                <TableHead>{t("projects.manifest.version")}</TableHead>
                <TableHead>{t("projects.manifest.provider")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {envEntries.map(([envType, spec]) => {
                const { version, provider } = specVersion(spec);
                return (
                  <TableRow key={envType}>
                    <TableCell className="font-medium">{envType}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {version}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {provider ?? "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        {venvChip && (
          <p className="text-xs text-muted-foreground" data-testid="manifest-venv-chip">
            {t("projects.env.venv")}:{" "}
            <span className="font-mono">{venvChip}</span>
          </p>
        )}

        {onSaveEnv ? (
          <ProjectEnvEditor
            vars={Object.fromEntries(staticVars)}
            unset={unsetVars}
            files={dotenvFiles}
            pathAdd={pathAdditions}
            onSave={onSaveEnv}
          />
        ) : (
          hasEnvBlock && (
            <div
              className="space-y-2 rounded-md border p-3"
              data-testid="manifest-env-block"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Variable className="h-3.5 w-3.5" />
                {t("projects.env.title")}
              </div>
              {staticVars.length > 0 && (
                <ul className="space-y-1">
                  {staticVars.map(([key, value]) => (
                    <li key={key} className="font-mono text-xs break-all">
                      <span className="text-foreground">{key}</span>
                      <span className="text-muted-foreground">={value}</span>
                    </li>
                  ))}
                </ul>
              )}
              {unsetVars.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("projects.env.unsetVars")}:{" "}
                  <span className="font-mono">{unsetVars.join(", ")}</span>
                </p>
              )}
              {dotenvFiles.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("projects.env.dotenvFiles")}:{" "}
                  <span className="font-mono">{dotenvFiles.join(", ")}</span>
                </p>
              )}
              {pathAdditions.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("projects.env.pathAdditions")}:{" "}
                  <span className="font-mono">{pathAdditions.join(", ")}</span>
                </p>
              )}
            </div>
          )
        )}

        <div className="flex justify-end">
          <Button
            size="sm"
            onClick={runApply}
            disabled={applying || envEntries.length === 0}
            className="gap-1.5"
          >
            {applying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {t("projects.apply")}
          </Button>
        </div>

        {result && (
          <ManifestApplyResult
            report={result}
            onDismiss={() => setResult(null)}
          />
        )}
      </CardContent>

      <ManifestTrustDialog
        prompt={trustPrompt}
        onConfirm={() => void confirmTrust()}
        onCancel={() => setTrustPrompt(null)}
      />
    </Card>
  );
}
