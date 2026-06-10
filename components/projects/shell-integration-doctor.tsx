"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Stethoscope,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { useShellIntegration } from "@/hooks/projects";
import type { ShellIntegrationReport } from "@/types/projects";

const LEVEL_ICON: Record<string, LucideIcon> = {
  ok: CheckCircle2,
  warn: AlertTriangle,
  error: XCircle,
};

const LEVEL_CLASS: Record<string, string> = {
  ok: "text-green-600",
  warn: "text-amber-600",
  error: "text-destructive",
};

/**
 * Activation diagnostics ("doctor") card: surfaces hook install state, shim /
 * PATH integration, shim-vs-hook conflicts and untrusted tracked projects. Runs
 * on mount and via a manual refresh.
 */
export function ShellIntegrationDoctor() {
  const { t } = useLocale();
  const { runDoctor } = useShellIntegration();
  const [report, setReport] = useState<ShellIntegrationReport | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setReport(await runDoctor());
    } finally {
      setLoading(false);
    }
  }, [runDoctor]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Card data-testid="shell-integration-doctor">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Stethoscope className="h-4 w-4" />
            {t("projects.doctor.title")}
          </CardTitle>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => void refresh()}
            disabled={loading}
            aria-label={t("projects.doctor.refresh")}
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {!report ? (
          <p className="text-sm text-muted-foreground">
            {t("projects.doctor.empty")}
          </p>
        ) : (
          report.checks.map((check) => {
            const Icon = LEVEL_ICON[check.level] ?? CheckCircle2;
            return (
              <div key={check.id} className="flex items-start gap-2">
                <Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    LEVEL_CLASS[check.level] ?? "text-muted-foreground"
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{check.title}</p>
                  <p className="text-xs text-muted-foreground break-words">
                    {check.detail}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
