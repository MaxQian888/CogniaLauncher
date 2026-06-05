"use client";

import { useCallback, useState } from "react";
import { FolderOpen, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useLocale } from "@/components/providers/locale-provider";
import { useEnvironments } from "@/hooks/environments/use-environments";
import { useProjectPath } from "@/hooks/environments/use-auto-version";
import { isTauri } from "@/lib/tauri";
import { cn } from "@/lib/utils";

interface ProjectPathControlProps {
  className?: string;
}

function leafName(path: string | null | undefined): string | null {
  if (!path) return null;
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

export function ProjectPathControl({ className }: ProjectPathControlProps) {
  const isDesktop = isTauri();
  const { projectPath, setProjectPath } = useProjectPath();
  const { detectVersions } = useEnvironments();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  const handleBrowse = useCallback(async () => {
    if (!isDesktop) return;
    try {
      const dialogModule = await import("@tauri-apps/plugin-dialog").catch(
        () => null,
      );
      if (dialogModule?.open) {
        const selected = await dialogModule.open({
          directory: true,
          multiple: false,
          title: t("environments.selectProjectPath"),
        });
        if (selected && typeof selected === "string") {
          setProjectPath(selected);
          await detectVersions(selected);
          setOpen(false);
        }
      }
    } catch {
      // Dialog failed — leave current selection in place.
    }
  }, [detectVersions, isDesktop, setProjectPath, t]);

  const handleClear = useCallback(() => {
    setProjectPath(null);
    void detectVersions(".");
    setOpen(false);
  }, [detectVersions, setProjectPath]);

  if (!isDesktop) return null;

  const leaf = leafName(projectPath);
  const triggerLabel = leaf ?? t("environments.noProjectSelected");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "gap-2 max-w-60",
            !projectPath && "text-muted-foreground",
            className,
          )}
          aria-label={t("environments.projectPath")}
        >
          <FolderOpen className="h-4 w-4 shrink-0" />
          <span className="truncate">{triggerLabel}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-100">
        <div className="space-y-3">
          <PopoverHeader>
            <PopoverTitle>{t("environments.projectPath")}</PopoverTitle>
          </PopoverHeader>
          {projectPath ? (
            <code
              className="block font-mono text-xs bg-muted px-2 py-1.5 rounded break-all"
              title={projectPath}
            >
              {projectPath}
            </code>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("environments.noProjectSelected")}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              onClick={handleBrowse}
              size="sm"
              className="flex-1 gap-2"
            >
              <FolderOpen className="h-4 w-4" />
              {t("environments.selectProject")}
            </Button>
            {projectPath && (
              <Button
                onClick={handleClear}
                variant="outline"
                size="sm"
                className="gap-2"
                aria-label={t("common.clear")}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
