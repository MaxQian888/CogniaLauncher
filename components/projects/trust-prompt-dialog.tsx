"use client";

import {
  ShieldCheck,
  Terminal,
  Variable,
  Ban,
  Braces,
  AlertTriangle,
  FileText,
  FolderTree,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import type { ProjectTrustPrompt } from "@/types/projects";

interface TrustPromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prompt: ProjectTrustPrompt;
  onTrust: () => void | Promise<void>;
}

/**
 * Reviews a project's untrusted cognia.toml security surface (hook commands +
 * `[env]` keys / dotenv files / PATH additions) before the user grants trust.
 * Variable values are never shown — only their names — to avoid leaking secrets.
 */
export function TrustPromptDialog({
  open,
  onOpenChange,
  prompt,
  onTrust,
}: TrustPromptDialogProps) {
  const { t } = useLocale();

  const sections: Array<{
    icon: typeof Terminal;
    label: string;
    items: string[];
  }> = [
    { icon: Terminal, label: t("projects.trust.commands"), items: prompt.commands },
    { icon: Variable, label: t("projects.trust.envKeys"), items: prompt.envKeys },
    {
      icon: Ban,
      label: t("projects.trust.unsetKeys"),
      items: prompt.unsetKeys,
    },
    {
      icon: Braces,
      label: t("projects.trust.templatedKeys"),
      items: prompt.templatedKeys,
    },
    {
      icon: FileText,
      label: t("projects.trust.dotenvFiles"),
      items: prompt.dotenvFiles,
    },
    {
      icon: FolderTree,
      label: t("projects.trust.pathAdditions"),
      items: prompt.pathAdditions,
    },
  ].filter((section) => section.items.length > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-500" />
            {t("projects.trust.reviewTitle")}
          </DialogTitle>
          <DialogDescription>
            {prompt.reason === "changed"
              ? t("projects.trust.reviewChangedDescription")
              : t("projects.trust.reviewDescription")}
          </DialogDescription>
        </DialogHeader>

        <p
          className="truncate font-mono text-xs text-muted-foreground"
          title={prompt.manifestPath}
        >
          {prompt.manifestPath}
        </p>

        {prompt.execKeys.length > 0 && (
          <div className="space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              {t("projects.trust.execValues")}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("projects.trust.execWarning")}
            </p>
            <ul className="space-y-1">
              {prompt.execKeys.map((item) => (
                <li
                  key={item}
                  className="rounded bg-background/60 px-2 py-1 font-mono text-xs break-all"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="max-h-72 space-y-4 overflow-y-auto">
          {sections.map((section) => (
            <div key={section.label} className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <section.icon className="h-3.5 w-3.5" />
                {section.label}
              </div>
              <ul className="space-y-1">
                {section.items.map((item) => (
                  <li
                    key={item}
                    className="rounded bg-muted px-2 py-1 font-mono text-xs break-all"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void onTrust()} className="gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t("projects.trust.trustAction")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
