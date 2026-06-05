"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocale } from "@/components/providers/locale-provider";
import { EyeOff, Undo2 } from "lucide-react";
import type { IgnoredUpdatesSectionProps } from "@/types/packages";

/**
 * Managed list of ignored updates (one version or whole package), with
 * un-ignore actions. Rendered inside the Updates tab.
 */
export function IgnoredUpdatesSection({
  ignoredUpdates,
  onUnignore,
}: IgnoredUpdatesSectionProps) {
  const { t } = useLocale();

  if (ignoredUpdates.length === 0) {
    return null;
  }

  return (
    <Card data-testid="ignored-updates-section">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <EyeOff className="h-4 w-4" />
          {t("packages.ignoredUpdates")}
          <Badge variant="secondary">{ignoredUpdates.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {ignoredUpdates.map((entry) => {
          const scopedName = entry.provider
            ? `${entry.provider}:${entry.package}`
            : entry.package;
          return (
            <div
              key={`${entry.provider}:${entry.package}:${entry.ignored_version}`}
              className="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium">
                  {entry.package}
                </span>
                {entry.provider && (
                  <Badge variant="outline" className="shrink-0">
                    {entry.provider}
                  </Badge>
                )}
                <Badge variant="secondary" className="shrink-0">
                  {entry.ignored_version === "*"
                    ? t("packages.ignoredVersionAll")
                    : entry.ignored_version}
                </Badge>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onUnignore(scopedName, entry.ignored_version)}
                data-testid={`unignore-${entry.package}`}
              >
                <Undo2 className="mr-1 h-3.5 w-3.5" />
                {t("packages.unignore")}
              </Button>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
