"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Check, X, AlertTriangle, Package, Webhook } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import type { ManifestApplyReport } from "@/types/manifest";

interface ManifestApplyResultProps {
  report: ManifestApplyReport;
  onDismiss?: () => void;
}

/**
 * Renders a ManifestApplyReport: environments applied / errors, planned items,
 * hook outcomes, and custom package install results. Mirrors the apply-result
 * card pattern from the environments ProfileManager.
 */
export function ManifestApplyResult({
  report,
  onDismiss,
}: ManifestApplyResultProps) {
  const { t } = useLocale();

  const hasErrors =
    report.environment_errors.length > 0 ||
    (report.custom_errors?.length ?? 0) > 0 ||
    Boolean(report.hook_failure);

  return (
    <Card
      className={cn(
        "border",
        hasErrors
          ? "border-yellow-300 dark:border-yellow-700 bg-yellow-50/50 dark:bg-yellow-950/30"
          : "border-green-300 dark:border-green-700 bg-green-50/50 dark:bg-green-950/30",
      )}
      data-testid="manifest-apply-result"
    >
      <CardContent className="pt-4 space-y-2">
        <p className="text-sm font-medium flex items-center gap-2">
          {hasErrors ? (
            <AlertTriangle className="h-4 w-4 text-yellow-600" />
          ) : (
            <Check className="h-4 w-4 text-green-600" />
          )}
          {report.dry_run
            ? t("projects.applyResult.dryRunTitle")
            : t("projects.applyResult.title")}
        </p>

        {report.environments_applied.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {report.environments_applied.map((env) => (
              <Badge key={env} variant="default" className="text-xs gap-1">
                <Check className="h-3 w-3" />
                {env}
              </Badge>
            ))}
          </div>
        )}

        {report.environment_errors.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {report.environment_errors.map((err, i) => (
              <Badge key={i} variant="destructive" className="text-xs gap-1">
                <X className="h-3 w-3" />
                {err}
              </Badge>
            ))}
          </div>
        )}

        {report.custom_installed && report.custom_installed.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {report.custom_installed.map((pkg) => (
              <Badge key={pkg} variant="secondary" className="text-xs gap-1">
                <Package className="h-3 w-3" />
                {pkg}
              </Badge>
            ))}
          </div>
        )}

        {report.custom_errors && report.custom_errors.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {report.custom_errors.map((err, i) => (
              <Badge
                key={`custom-err-${i}`}
                variant="destructive"
                className="text-xs gap-1"
              >
                <X className="h-3 w-3" />
                {err}
              </Badge>
            ))}
          </div>
        )}

        {report.hook_outcomes && report.hook_outcomes.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {report.hook_outcomes.map((hook, i) => (
              <Badge
                key={`hook-${i}`}
                variant={hook.success ? "secondary" : "destructive"}
                className="text-xs gap-1 font-mono"
              >
                <Webhook className="h-3 w-3" />
                {hook.command}
              </Badge>
            ))}
          </div>
        )}

        {report.planned.length > 0 &&
          report.environments_applied.length === 0 && (
            <div className="flex flex-wrap gap-1">
              {report.planned.map((item) => (
                <Badge
                  key={item}
                  variant="outline"
                  className="text-xs font-mono"
                >
                  {item}
                </Badge>
              ))}
            </div>
          )}

        {onDismiss && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onDismiss}
            className="mt-1"
          >
            {t("common.dismiss")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
