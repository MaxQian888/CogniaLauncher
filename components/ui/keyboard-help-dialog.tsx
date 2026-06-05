"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useLocale } from "@/components/providers/locale-provider";

export interface KeyboardShortcutItem {
  keys: string[];
  descKey: string;
}

export interface KeyboardShortcutGroup {
  titleKey: string;
  items: KeyboardShortcutItem[];
}

export interface KeyboardHelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  titleKey: string;
  descriptionKey: string;
  groups: KeyboardShortcutGroup[];
  /** Optional override for the dialog max-width class (default `max-w-md`). */
  maxWidthClass?: string;
}

export function KeyboardHelpDialog({
  open,
  onOpenChange,
  titleKey,
  descriptionKey,
  groups,
  maxWidthClass = "max-w-md",
}: KeyboardHelpDialogProps) {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={maxWidthClass}>
        <DialogHeader>
          <DialogTitle>{t(titleKey)}</DialogTitle>
          <DialogDescription>{t(descriptionKey)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {groups.map((group) => (
            <div key={group.titleKey}>
              <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t(group.titleKey)}
              </div>
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li
                    key={item.descKey}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-muted-foreground">{t(item.descKey)}</span>
                    <span className="flex items-center gap-1">
                      {item.keys.map((key) => (
                        <Badge
                          key={key}
                          variant="outline"
                          className="rounded-md px-1.5 py-0.5 font-mono text-[10px]"
                        >
                          {key}
                        </Badge>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
