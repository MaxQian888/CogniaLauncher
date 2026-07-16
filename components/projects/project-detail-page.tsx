"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ArrowLeft, FolderGit2, Loader2, Play, RefreshCw } from "lucide-react";
import { LanguageIcon } from "@/components/provider-management/provider-icon";
import { useLocale } from "@/components/providers/locale-provider";
import { useProjects } from "@/hooks/projects/use-projects";
import { useProjectManifest } from "@/hooks/projects/use-project-manifest";
import { ConfigChainInspector } from "./config-chain-inspector";
import { DriftBadge } from "./drift-badge";
import { ManifestPanel } from "./manifest-panel";
import { ProjectProfileSwitcher } from "./project-profile-switcher";
import { ProjectTasksPanel } from "./project-tasks-panel";
import { TrustBadge } from "./trust-badge";
import type { TrackedProject } from "@/types/projects";

interface ProjectDetailPageProps {
  projectPath: string;
}

/**
 * Full-page project detail (query-param route `/projects/detail?path=…`):
 * overview (trust / drift / profile / detected environments), the manifest
 * panel with the `[env]` editor, the Tasks panel and the config-chain
 * inspector.
 */
export function ProjectDetailPage({ projectPath }: ProjectDetailPageProps) {
  const { t } = useLocale();
  const router = useRouter();
  const { trackedProjects, refresh, refreshingPaths } = useProjects();
  const { drift, manifestDoc, apply, setEnv } = useProjectManifest(projectPath);
  const [applying, setApplying] = useState(false);

  // Derived from the registry list (source of truth); untracked paths fall
  // back to a minimal shell so the panels still work.
  const project = useMemo<TrackedProject | null>(
    () =>
      trackedProjects.find((entry) => entry.path === projectPath) ?? null,
    [trackedProjects, projectPath],
  );

  const isRefreshing = refreshingPaths[projectPath] === true;

  const handleApply = useCallback(async () => {
    setApplying(true);
    try {
      await apply();
    } finally {
      setApplying(false);
    }
  }, [apply]);

  const name = project?.name ?? projectPath;
  const detected = project?.detected ?? [];

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push("/projects")}
            aria-label={t("common.back")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <FolderGit2 className="h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold">{name}</h1>
            <p className="truncate font-mono text-xs text-muted-foreground">
              {projectPath}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TrustBadge projectPath={projectPath} />
          <DriftBadge
            report={drift}
            hasManifest={project?.hasManifest ?? manifestDoc !== null}
          />
          <ProjectProfileSwitcher projectPath={projectPath} />
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refresh(projectPath)}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={isRefreshing ? "mr-1 h-3.5 w-3.5 animate-spin" : "mr-1 h-3.5 w-3.5"}
            />
            {t("common.refresh")}
          </Button>
          <Button size="sm" onClick={() => void handleApply()} disabled={applying}>
            {applying ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="mr-1 h-3.5 w-3.5" />
            )}
            {t("projects.card.apply")}
          </Button>
        </div>
      </div>

      {detected.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              {t("projects.detail.detectedEnvironments")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {detected.map((env) => (
              <Badge
                key={`${env.envType}-${env.source}`}
                variant="outline"
                className="gap-1.5"
              >
                <LanguageIcon languageId={env.envType} className="h-3.5 w-3.5" />
                {env.envType}@{env.version}
                <span className="text-[10px] text-muted-foreground">
                  {env.source}
                </span>
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <ManifestPanel
            manifest={manifestDoc}
            onApply={apply}
            onSaveEnv={setEnv}
          />
        </div>
        <div className="space-y-4">
          <ProjectTasksPanel projectPath={projectPath} />
          <ConfigChainInspector projectPath={projectPath} />
        </div>
      </div>
    </div>
  );
}
