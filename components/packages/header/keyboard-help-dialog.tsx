"use client";

import { KeyboardHelpDialog as KeyboardHelpDialogPrimitive } from "@/components/ui/keyboard-help-dialog";
import { PACKAGES_SHORTCUT_GROUPS } from "./packages-shortcut-groups";

interface KeyboardHelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function KeyboardHelpDialog({ open, onOpenChange }: KeyboardHelpDialogProps) {
  return (
    <KeyboardHelpDialogPrimitive
      open={open}
      onOpenChange={onOpenChange}
      titleKey="packages.shortcuts.title"
      descriptionKey="packages.shortcuts.description"
      groups={PACKAGES_SHORTCUT_GROUPS}
    />
  );
}
