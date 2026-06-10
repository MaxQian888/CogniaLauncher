"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  TerminalSquare,
  Check,
  Copy,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { useShellIntegration } from "@/hooks/projects";
import { writeClipboard } from "@/lib/clipboard";
import type { HookInstallStatus } from "@/types/projects";

/**
 * Shell-integration workspace: detected shells with per-shell install state,
 * Install/Uninstall buttons, a copy-snippet fallback, and explicit
 * cmd-unsupported messaging (status.supported === false). Dismissable.
 */
export function ShellIntegrationPanel() {
  const { t } = useLocale();
  const { shellStatus, dismissed, detect, install, uninstall, generate, dismiss } =
    useShellIntegration();
  const [busyShell, setBusyShell] = useState<string | null>(null);

  useEffect(() => {
    void detect();
  }, [detect]);

  const handleInstall = useCallback(
    async (shell: string) => {
      setBusyShell(shell);
      try {
        await install(shell);
      } finally {
        setBusyShell(null);
      }
    },
    [install],
  );

  const handleUninstall = useCallback(
    async (shell: string) => {
      setBusyShell(shell);
      try {
        await uninstall(shell);
      } finally {
        setBusyShell(null);
      }
    },
    [uninstall],
  );

  const handleCopy = useCallback(
    async (shell: string) => {
      const snippet = await generate(shell);
      if (!snippet) return;
      try {
        await writeClipboard(snippet.snippet);
        toast.success(t("projects.shellIntegration.snippetCopied"));
      } catch {
        toast.error(t("common.copyFailed"));
      }
    },
    [generate, t],
  );

  if (dismissed) return null;

  const shells = shellStatus ?? [];

  return (
    <Card data-testid="shell-integration-panel">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-sm flex items-center gap-2">
              <TerminalSquare className="h-4 w-4" />
              {t("projects.shellIntegration.title")}
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              {t("projects.shellIntegration.description")}
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={dismiss}
            aria-label={t("projects.shellIntegration.dismiss")}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-xs text-muted-foreground">
          {t("projects.shellIntegration.instructions")}
        </p>
        {shells.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("projects.shellIntegration.detectedShell")}: —
          </p>
        ) : (
          <div className="space-y-2">
            {shells.map((status) => (
              <ShellRow
                key={status.shell}
                status={status}
                busy={busyShell === status.shell}
                onInstall={() => handleInstall(status.shell)}
                onUninstall={() => handleUninstall(status.shell)}
                onCopy={() => handleCopy(status.shell)}
                t={t}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface ShellRowProps {
  status: HookInstallStatus;
  busy: boolean;
  onInstall: () => void;
  onUninstall: () => void;
  onCopy: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

function ShellRow({
  status,
  busy,
  onInstall,
  onUninstall,
  onCopy,
  t,
}: ShellRowProps) {
  // Unsupported shells (e.g. cmd) cannot install the hook — show the note.
  if (!status.supported) {
    return (
      <Alert data-testid={`shell-row-${status.shell}`}>
        <AlertDescription className="flex items-center gap-2 text-xs">
          <Badge variant="outline" className="font-mono">
            {status.shell}
          </Badge>
          <span>
            {status.note ?? t("projects.shellIntegration.cmdUnsupported")}
          </span>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div
      className="flex items-center gap-2 rounded-md border p-2"
      data-testid={`shell-row-${status.shell}`}
    >
      <Badge variant="outline" className="font-mono shrink-0">
        {status.shell}
      </Badge>
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {status.installed ? (
          <>
            <Check className="h-3 w-3 text-green-600" />
            {t("projects.shellIntegration.installed")}
          </>
        ) : (
          t("projects.shellIntegration.notInstalled")
        )}
      </span>
      <div className="ml-auto flex items-center gap-1">
        {status.installed ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onUninstall}
            disabled={busy}
            className="gap-1.5 h-7"
          >
            {busy ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Trash2 className="h-3 w-3" />
            )}
            {t("projects.shellIntegration.uninstall")}
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={onInstall}
            disabled={busy}
            className="gap-1.5 h-7"
          >
            {busy ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Plus className="h-3 w-3" />
            )}
            {t("projects.shellIntegration.install")}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={onCopy}
          className="gap-1.5 h-7"
        >
          <Copy className="h-3 w-3" />
          {t("projects.shellIntegration.copySnippet")}
        </Button>
      </div>
    </div>
  );
}
