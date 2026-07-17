"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { FileStack, Layers, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import * as tauri from "@/lib/tauri";
import type {
  ChainProvenanceEntry,
  ConfigChainReport,
} from "@/types/projects";

interface ConfigChainInspectorProps {
  projectPath: string;
  className?: string;
}

function layerFileName(path: string): string {
  const index = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
  return index >= 0 ? path.slice(index + 1) : path;
}

function ProvenanceSection({
  title,
  entries,
}: {
  title: string;
  entries: ChainProvenanceEntry[];
}) {
  if (entries.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <ul className="space-y-0.5">
        {entries.map((entry, index) => (
          <li
            key={`${entry.name}-${index}`}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <span className="truncate font-mono">{entry.name}</span>
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-muted-foreground">
                {entry.value}
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {layerFileName(entry.layerPath)}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-96 break-all">
                  {entry.layerPath}
                </TooltipContent>
              </Tooltip>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Config-chain inspector ("why is this active", mise `cfg` equivalent): the
 * manifest layers governing a project with their trust states, plus per-key
 * provenance for versions, [env] vars, tasks and aliases.
 */
export function ConfigChainInspector({
  projectPath,
  className,
}: ConfigChainInspectorProps) {
  const { t } = useLocale();
  const [report, setReport] = useState<ConfigChainReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!tauri.isTauri()) return;
    setLoading(true);
    try {
      setReport(await tauri.projectConfigChain(projectPath));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectPath]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Card className={cn(className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4" />
              {t("projects.configChain.title")}
            </CardTitle>
            <CardDescription>
              {t("projects.configChain.description")}
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void refresh()}
            disabled={loading}
            aria-label={t("common.refresh")}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {report && report.layers.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {t("projects.configChain.empty")}
          </p>
        )}

        {report && report.layers.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              {t("projects.configChain.layers")}
            </p>
            <ol className="space-y-1">
              {report.layers.map((layer, index) => (
                <li
                  key={layer.path}
                  className="flex items-center gap-2 text-sm"
                >
                  <span className="w-4 text-right text-xs text-muted-foreground">
                    {index + 1}.
                  </span>
                  <FileStack className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="truncate font-mono">{layer.path}</span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {layer.kind === "local"
                        ? t("projects.configChain.localLayer")
                        : t("projects.configChain.projectLayer")}
                    </TooltipContent>
                  </Tooltip>
                  {layer.kind === "local" && (
                    <Badge variant="outline" className="text-[10px]">
                      local
                    </Badge>
                  )}
                  {layer.trust === "trusted" && (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-green-600 dark:text-green-400" />
                  )}
                  {(layer.trust === "needs_confirm" ||
                    layer.trust === "changed") && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-yellow-600 dark:text-yellow-400" />
                      </TooltipTrigger>
                      <TooltipContent>
                        {t("projects.configChain.untrustedLayer")}
                      </TooltipContent>
                    </Tooltip>
                  )}
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">
              {t("projects.configChain.precedenceNote")}
            </p>
          </div>
        )}

        {report && report.errors.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-destructive">
              {t("projects.configChain.parseErrors")}
            </p>
            {report.errors.map((entry) => (
              <p key={entry.name} className="truncate text-xs text-destructive">
                {entry.name}: {entry.value}
              </p>
            ))}
          </div>
        )}

        {report && (
          <>
            <ProvenanceSection
              title={t("projects.configChain.environments")}
              entries={report.environments}
            />
            <ProvenanceSection
              title={t("projects.configChain.envVars")}
              entries={report.envVars}
            />
            <ProvenanceSection
              title={t("projects.configChain.tasks")}
              entries={report.tasks}
            />
            <ProvenanceSection
              title={t("projects.configChain.aliases")}
              entries={report.aliases}
            />
            <ProvenanceSection
              title={t("projects.configChain.hooks")}
              entries={report.hooks}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}
