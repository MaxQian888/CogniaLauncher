"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderGit2, ExternalLink } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DashboardClickableRow,
  DashboardEmptyState,
} from "@/components/dashboard/dashboard-primitives";
import { useProjects } from "@/hooks/projects/use-projects";
import { useLocale } from "@/components/providers/locale-provider";

/**
 * Dashboard widget: the tracked-project workspace at a glance — name, active
 * badge and detected environments, linking into the project detail page.
 */
export function ProjectsWidget({ limit = 5 }: { limit?: number }) {
  const { t } = useLocale();
  const router = useRouter();
  const { trackedProjects, activeProjectPath } = useProjects();

  const visible = trackedProjects.slice(0, limit);

  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <FolderGit2 className="h-4 w-4 text-primary" />
          {t("dashboard.widgets.projects")}
        </CardTitle>
        <CardDescription className="text-xs">
          {t("dashboard.widgets.projectsDesc")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-1">
        {visible.length === 0 ? (
          <DashboardEmptyState
            message={t("projects.empty.title")}
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/projects">{t("nav.projects")}</Link>
              </Button>
            }
          />
        ) : (
          <>
            {visible.map((project) => (
              <DashboardClickableRow
                key={project.path}
                onClick={() =>
                  router.push(
                    `/projects/detail?path=${encodeURIComponent(project.path)}`,
                  )
                }
              >
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">
                    {project.name}
                    {activeProjectPath === project.path && (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        {t("projects.activeBadge")}
                      </Badge>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {project.detected.slice(0, 3).map((env) => (
                      <Badge
                        key={env.envType}
                        variant="secondary"
                        className="text-[10px]"
                      >
                        {env.envType}@{env.version}
                      </Badge>
                    ))}
                    {project.detected.length > 3 && (
                      <span className="text-[10px] text-muted-foreground">
                        +{project.detected.length - 3}
                      </span>
                    )}
                  </span>
                </div>
              </DashboardClickableRow>
            ))}
            <div className="pt-1">
              <Button asChild variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                <Link href="/projects">
                  <ExternalLink className="h-3 w-3" />
                  {t("dashboard.widgets.projectsViewAll")}
                </Link>
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
