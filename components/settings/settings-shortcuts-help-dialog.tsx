"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { isMac } from "@/lib/platform";
import type { TranslateFunction } from "@/types/settings";

interface SettingsShortcutsHelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  t: TranslateFunction;
}

interface ShortcutRow {
  keys: { key: string; modifier?: "ctrl" | "ctrlShift" }[];
  labelKey: string;
}

const ROWS: ShortcutRow[] = [
  { keys: [{ key: "S", modifier: "ctrl" }], labelKey: "settings.shortcutsHelp.save" },
  { keys: [{ key: "R", modifier: "ctrlShift" }], labelKey: "settings.shortcutsHelp.reset" },
  { keys: [{ key: "Esc" }], labelKey: "settings.shortcutsHelp.escape" },
  { keys: [{ key: "/" }], labelKey: "settings.shortcutsHelp.search" },
  { keys: [{ key: "↑" }, { key: "↓" }], labelKey: "settings.shortcutsHelp.navigate" },
  { keys: [{ key: "Home" }, { key: "End" }], labelKey: "settings.shortcutsHelp.jumpFirstLast" },
  { keys: [{ key: "?" }], labelKey: "settings.shortcutsHelp.showHelp" },
];

/**
 * Dialog summarising every keyboard shortcut bound by useSettingsShortcuts.
 * Reuses the shared Kbd / KbdGroup primitives so each shortcut renders with the
 * same visual treatment used elsewhere (e.g., the sidebar nav hint footer).
 */
export function SettingsShortcutsHelpDialog({
  open,
  onOpenChange,
  t,
}: SettingsShortcutsHelpDialogProps) {
  const mac = isMac();
  const modKey = mac ? "⌘" : "Ctrl";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.shortcutsHelp.title")}</DialogTitle>
          <DialogDescription>
            {t("settings.shortcutsHelp.description")}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 pt-2 text-sm">
          {ROWS.map((row) => (
            <div key={row.labelKey} className="contents">
              <dt className="flex items-center gap-1">
                {row.keys.map((entry, idx) => (
                  <KbdGroup key={`${entry.key}-${idx}`} className="gap-1">
                    {entry.modifier === "ctrl" && <Kbd>{modKey}</Kbd>}
                    {entry.modifier === "ctrlShift" && (
                      <>
                        <Kbd>{modKey}</Kbd>
                        <Kbd>{mac ? "⇧" : "Shift"}</Kbd>
                      </>
                    )}
                    <Kbd>{entry.key}</Kbd>
                  </KbdGroup>
                ))}
              </dt>
              <dd className="text-muted-foreground">{t(row.labelKey)}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
