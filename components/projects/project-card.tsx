"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FolderGit2,
  Play,
  RefreshCw,
  Trash2,
  MoreVertical,
  FileUp,
  FileText,
  Layers,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { LanguageIcon } from "@/components/provider-management/provider-icon";
import { useLocale } from "@/components/providers/locale-provider";
import { DriftBadge } from "./drift-badge";
import { ManifestPanel } from "./manifest-panel";
import { ProjectProfileSwitcher } from "./project-profile-switcher";
import { TrustBadge } from "./trust-badge";
import { useProjectManifest } from "@/hooks/projects";
import type { TrackedProject } from "@/types/projects";

interface ProjectCardProps {
  project: TrackedProject;
  isActive: boolean;
  isRefreshing: boolean;
  onSelect: () => void;
  onRefresh: () => void;
  onRemove: () => void;
}

export function ProjectCard({
  project,
  isActive,
  isRefreshing,
  onSelect,
  onRefresh,
  onRemove,
}: ProjectCardProps) {
  const { t } = useLocale();
  const { drift, manifestDoc, apply, syncLocalPins, setEnv } =
    useProjectManifest(project.path);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const handleApply = useCallback(async () => {
    setApplying(true);
    try {
      await apply();
    } finally {
      setApplying(false);
    }
  }, [apply]);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      await syncLocalPins();
    } finally {
      setSyncing(false);
    }
  }, [syncLocalPins]);

  return (
    <Card
      className={isActive ? "border-primary" : undefined}
      data-testid="project-card"
      data-active={isActive}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onSelect}
            className="min-w-0 flex-1 text-left"
            data-testid="project-card-select"
          >
            <CardTitle className="text-sm flex items-center gap-2">
              <FolderGit2 className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">{project.name}</span>
              {isActive && (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              )}
            </CardTitle>
            <p
              className="mt-1 truncate font-mono text-xs text-muted-foreground"
              title={project.path}
            >
              {project.path}
            </p>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0"
                aria-label={t("projects.card.moreActions")}
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleSync} className="gap-2">
                {syncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileUp className="h-3.5 w-3.5" />
                )}
                {t("projects.syncLocalPins")}
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="gap-2">
                <Link href="/environments">
                  <Layers className="h-3.5 w-3.5" />
                  {t("projects.card.openInEnvironments")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setConfirmOpen(true)}
                className="gap-2 text-destructive focus:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t("projects.removeProject")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {project.detected.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {project.detected.map((env) => (
              <Badge
                key={`${env.envType}-${env.version}`}
                variant="outline"
                className="gap-1.5 text-xs font-mono"
              >
                <LanguageIcon languageId={env.envType} size={14} />
                {env.envType}@{env.version}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <DriftBadge report={drift} hasManifest={project.hasManifest} />
          <TrustBadge projectPath={project.path} />
          <ProjectProfileSwitcher projectPath={project.path} />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleApply}
            disabled={applying || !project.hasManifest}
            className="gap-1.5"
          >
            {applying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {t("projects.apply")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="gap-1.5"
          >
            {isRefreshing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {t("projects.refresh")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDetailsOpen(true)}
            className="gap-1.5"
            data-testid="project-card-details"
          >
            <FileText className="h-3.5 w-3.5" />
            {t("projects.card.details")}
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="gap-1.5"
            data-testid="project-card-open-detail"
          >
            <Link
              href={`/projects/detail?path=${encodeURIComponent(project.path)}`}
            >
              <Layers className="h-3.5 w-3.5" />
              {t("projects.card.openDetail")}
            </Link>
          </Button>
        </div>
      </CardContent>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderGit2 className="h-4 w-4 text-primary" />
              {project.name}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs break-all">
              {project.path}
            </DialogDescription>
          </DialogHeader>
          <ManifestPanel
            manifest={manifestDoc}
            onApply={apply}
            onSaveEnv={setEnv}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("projects.confirmRemove.title")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("projects.confirmRemove.description", { name: project.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={onRemove}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("projects.removeProject")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
