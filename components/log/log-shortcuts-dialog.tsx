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

interface LogShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ShortcutEntry {
  keys: string[];
  labelKey: string;
}

const SHORTCUTS: ShortcutEntry[] = [
  { keys: ["/"], labelKey: "logs.shortcuts.search" },
  { keys: ["Esc"], labelKey: "logs.shortcuts.escape" },
  { keys: ["j"], labelKey: "logs.shortcuts.next" },
  { keys: ["k"], labelKey: "logs.shortcuts.prev" },
  { keys: ["b"], labelKey: "logs.shortcuts.bookmark" },
  { keys: ["p"], labelKey: "logs.shortcuts.pause" },
  { keys: ["a"], labelKey: "logs.shortcuts.autoscroll" },
  { keys: ["1", "2", "3", "4", "5"], labelKey: "logs.shortcuts.toggleLevel" },
  { keys: ["0"], labelKey: "logs.shortcuts.toggleAll" },
  { keys: ["Ctrl", "L"], labelKey: "logs.shortcuts.clear" },
  { keys: ["Ctrl", "R"], labelKey: "logs.shortcuts.refresh" },
  { keys: ["?"], labelKey: "logs.shortcuts.help" },
];

export function LogShortcutsDialog({
  open,
  onOpenChange,
}: LogShortcutsDialogProps) {
  const { t } = useLocale();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="log-shortcuts-dialog">
        <DialogHeader>
          <DialogTitle>{t("logs.shortcuts.title")}</DialogTitle>
          <DialogDescription>
            {t("logs.shortcuts.description")}
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-1.5">
          {SHORTCUTS.map((shortcut) => (
            <li
              key={shortcut.keys.join("+")}
              className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted/40"
            >
              <span className="text-foreground">{t(shortcut.labelKey)}</span>
              <span className="flex items-center gap-1">
                {shortcut.keys.map((key, idx) => (
                  <span key={`${key}-${idx}`} className="flex items-center gap-1">
                    {idx > 0 && shortcut.keys.length > 2 ? (
                      <span className="text-muted-foreground">/</span>
                    ) : idx > 0 ? (
                      <span className="text-muted-foreground">+</span>
                    ) : null}
                    <Badge
                      variant="outline"
                      className="font-mono text-[11px] tabular-nums"
                    >
                      {key}
                    </Badge>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
