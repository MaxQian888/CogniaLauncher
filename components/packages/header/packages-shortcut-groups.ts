import type { KeyboardShortcutGroup } from "@/components/ui/keyboard-help-dialog";

export const PACKAGES_SHORTCUT_GROUPS: KeyboardShortcutGroup[] = [
  {
    titleKey: "packages.shortcuts.groupSearch",
    items: [
      { keys: ["/"], descKey: "packages.shortcuts.focusSearch" },
      { keys: ["Ctrl", "F"], descKey: "packages.shortcuts.focusSearchAlt" },
      { keys: ["Esc"], descKey: "packages.shortcuts.clearOrClose" },
    ],
  },
  {
    titleKey: "packages.shortcuts.groupNavigation",
    items: [
      { keys: ["J"], descKey: "packages.shortcuts.moveDown" },
      { keys: ["K"], descKey: "packages.shortcuts.moveUp" },
      { keys: ["Enter"], descKey: "packages.shortcuts.openDetail" },
    ],
  },
  {
    titleKey: "packages.shortcuts.groupActions",
    items: [
      { keys: ["I"], descKey: "packages.shortcuts.install" },
      { keys: ["U"], descKey: "packages.shortcuts.uninstall" },
      { keys: ["R"], descKey: "packages.shortcuts.checkUpdates" },
    ],
  },
  {
    titleKey: "packages.shortcuts.groupView",
    items: [
      { keys: ["D"], descKey: "packages.shortcuts.toggleDensity" },
      { keys: ["V"], descKey: "packages.shortcuts.toggleView" },
      { keys: ["?"], descKey: "packages.shortcuts.showHelp" },
    ],
  },
];
