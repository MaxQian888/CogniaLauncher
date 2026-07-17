"use client";

import { useEffect, useRef } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoadingSkeleton } from "@/components/layout/page-loading-skeleton";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Monitor, FolderPlus, FolderGit2 } from "lucide-react";
import { isTauri } from "@/lib/tauri";
import { useLocale } from "@/components/providers/locale-provider";
import { useProjects } from "@/hooks/projects";
import { ManifestWorkspaceDialog } from "@/components/packages/manifest/manifest-workspace-dialog";
import { ProjectCard } from "./project-card";
import { ShellIntegrationPanel } from "./shell-integration-panel";
import { ShellIntegrationDoctor } from "./shell-integration-doctor";

export function ProjectsView() {
  const isDesktop = isTauri();
  const { t } = useLocale();
  const {
    trackedProjects,
    activeProjectPath,
    loading,
    refreshingPaths,
    list,
    add,
    remove,
    refresh,
    setActiveProject,
  } = useProjects();

  const initializedRef = useRef(false);
  useEffect(() => {
    if (!isDesktop || initializedRef.current) return;
    initializedRef.current = true;
    void list();
  }, [isDesktop, list]);

  if (!isDesktop) {
    return (
      <div className="p-4 md:p-6">
        <PageHeader
          title={t("projects.title")}
          description={t("projects.description")}
        />
        <Empty className="border-none py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Monitor />
            </EmptyMedia>
            <EmptyTitle>{t("projects.desktopOnly")}</EmptyTitle>
            <EmptyDescription>
              {t("projects.desktopOnlyDescription")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  if (loading && trackedProjects.length === 0) {
    return <PageLoadingSkeleton variant="cards" />;
  }

  const activeProject = trackedProjects.find(
    (p) => p.path === activeProjectPath,
  );

  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader
        title={t("projects.title")}
        description={t("projects.description")}
        actions={
          <div className="flex items-center gap-2">
            {activeProject && (
              <Badge variant="secondary" className="gap-1.5 max-w-48">
                <FolderGit2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {t("projects.card.activeProject", {
                    name: activeProject.name,
                  })}
                </span>
              </Badge>
            )}
            <ManifestWorkspaceDialog
              trigger={
                <Button size="sm" variant="outline" className="gap-2">
                  <FolderGit2 className="h-4 w-4" />
                  {t("projects.manifestWorkspace")}
                </Button>
              }
            />
            <Button size="sm" onClick={() => void add()} className="gap-2">
              <FolderPlus className="h-4 w-4" />
              {t("projects.addProject")}
            </Button>
          </div>
        }
      />

      <ShellIntegrationPanel />

      <ShellIntegrationDoctor />

      {trackedProjects.length === 0 ? (
        <Empty className="border-none py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderGit2 />
            </EmptyMedia>
            <EmptyTitle>{t("projects.empty.title")}</EmptyTitle>
            <EmptyDescription>
              {t("projects.empty.description")}
            </EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => void add()} className="gap-2">
            <FolderPlus className="h-4 w-4" />
            {t("projects.addProject")}
          </Button>
        </Empty>
      ) : (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          {trackedProjects.map((project) => (
            <ProjectCard
              key={project.path}
              project={project}
              isActive={project.path === activeProjectPath}
              isRefreshing={Boolean(refreshingPaths[project.path])}
              onSelect={() => setActiveProject(project.path)}
              onRefresh={() => void refresh(project.path)}
              onRemove={() => void remove(project.path)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
