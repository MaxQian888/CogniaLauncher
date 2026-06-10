"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert, ShieldX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { useLocale } from "@/components/providers/locale-provider";
import { useProjectStore } from "@/lib/stores/project";
import { useProjectTrust } from "@/hooks/projects";
import { TrustPromptDialog } from "./trust-prompt-dialog";

interface TrustBadgeProps {
  projectPath: string;
}

/**
 * Trust state for a project's cognia.toml. Hidden when the project has no
 * manifest or no security surface (nothing to trust). For an untrusted/changed
 * manifest it surfaces a warning button that opens the review dialog; for a
 * trusted one it shows a badge with a revoke action.
 */
export function TrustBadge({ projectPath }: TrustBadgeProps) {
  const { t } = useLocale();
  const info = useProjectStore((s) => s.trustByPath[projectPath]);
  const { refreshTrust, trust, revokeTrust } = useProjectTrust();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);

  useEffect(() => {
    void refreshTrust(projectPath);
  }, [projectPath, refreshTrust]);

  if (
    !info ||
    info.status === "no_manifest" ||
    info.status === "no_security"
  ) {
    return null;
  }

  if (info.status === "trusted") {
    return (
      <>
        <Badge
          variant="outline"
          className="cursor-pointer gap-1.5 border-green-500/40 text-xs"
          onClick={() => setRevokeOpen(true)}
          data-testid="trust-badge-trusted"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-green-600" />
          {t("projects.trust.trusted")}
        </Badge>
        <AlertDialog open={revokeOpen} onOpenChange={setRevokeOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <ShieldX className="h-4 w-4 text-destructive" />
                {t("projects.trust.revokeConfirmTitle")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t("projects.trust.revokeConfirmDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => void revokeTrust(projectPath)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {t("projects.trust.revoke")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

  // needs_confirm | changed
  const label =
    info.status === "changed"
      ? t("projects.trust.changed")
      : t("projects.trust.untrusted");

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-6 gap-1.5 border-amber-500/50 text-xs text-amber-600 hover:text-amber-600"
        onClick={() => setReviewOpen(true)}
        data-testid="trust-badge-untrusted"
      >
        <ShieldAlert className="h-3.5 w-3.5" />
        {label}
      </Button>
      {info.prompt && (
        <TrustPromptDialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          prompt={info.prompt}
          onTrust={async () => {
            await trust(projectPath);
            setReviewOpen(false);
          }}
        />
      )}
    </>
  );
}
