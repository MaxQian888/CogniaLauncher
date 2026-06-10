"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Layers, Check, Loader2, ChevronDown } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { useProjectProfiles } from "@/hooks/projects";

interface ProjectProfileSwitcherProps {
  projectPath: string;
}

/**
 * Dropdown of the project's `[profiles.*]` entries with the active profile
 * checked. Selecting one persists + re-applies via the backend.
 */
export function ProjectProfileSwitcher({
  projectPath,
}: ProjectProfileSwitcherProps) {
  const { t } = useLocale();
  const { profiles, activeProfile, switching, switchProfile } =
    useProjectProfiles(projectPath);

  if (profiles.length === 0) return null;

  const label = activeProfile ?? t("projects.profileSwitcher.none");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 max-w-44"
          disabled={switching}
          data-testid="project-profile-switcher"
        >
          {switching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Layers className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">{label}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          {t("projects.profileSwitcher.title")}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => void switchProfile(null)}
          className="gap-2"
        >
          {activeProfile === null ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <span className="w-3.5" />
          )}
          {t("projects.profileSwitcher.none")}
        </DropdownMenuItem>
        {profiles.map((profile) => (
          <DropdownMenuItem
            key={profile}
            onClick={() => void switchProfile(profile)}
            className="gap-2"
          >
            {activeProfile === profile ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <span className="w-3.5" />
            )}
            {profile}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
