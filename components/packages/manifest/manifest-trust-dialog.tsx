"use client";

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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useLocale } from "@/components/providers/locale-provider";
import { ShieldAlert } from "lucide-react";
import type { ManifestTrustDialogProps } from "@/types/packages";

/**
 * mise-style trust confirmation: shown before a manifest's hooks may run for
 * the first time (or again after their content changed). Lists every command
 * the manifest declares so the user reviews exactly what would execute.
 */
export function ManifestTrustDialog({
  prompt,
  onConfirm,
  onCancel,
}: ManifestTrustDialogProps) {
  const { t } = useLocale();

  return (
    <AlertDialog open={prompt !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent data-testid="manifest-trust-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-500" />
            {t("packages.manifest.trust.title")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {prompt?.reason === "changed"
              ? t("packages.manifest.trust.changedDescription")
              : t("packages.manifest.trust.description")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {prompt && (
          <div className="flex flex-col gap-2">
            <p className="break-all text-xs text-muted-foreground">
              {prompt.manifest_path}
            </p>
            <ScrollArea className="max-h-[30vh] rounded-md border">
              <div className="flex flex-col gap-1 p-2">
                {prompt.commands.map((command, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-2 rounded px-2 py-1"
                  >
                    <Badge variant="outline" className="mt-0.5 shrink-0 text-xs">
                      {index + 1}
                    </Badge>
                    <code className="break-all font-mono text-xs">{command}</code>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="manifest-trust-cancel">
            {t("packages.manifest.trust.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            data-testid="manifest-trust-confirm"
            onClick={() => prompt && onConfirm(prompt)}
          >
            {t("packages.manifest.trust.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
