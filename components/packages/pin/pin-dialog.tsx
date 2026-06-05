"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useLocale } from "@/components/providers/locale-provider";
import { Loader2, Pin, Lock, GitBranch } from "lucide-react";
import type { PinKind } from "@/types/tauri";
import type { PinDialogProps } from "@/types/packages";

/** Wildcard version pattern: dot-separated numbers or "*" / "x" segments. */
const GATING_PATTERN_RE = /^(\d+|[*xX])(\.(\d+|[*xX]))*$/;

export function isValidGatingPattern(pattern: string): boolean {
  return GATING_PATTERN_RE.test(pattern.trim());
}

const KIND_OPTIONS: Array<{
  kind: PinKind;
  icon: typeof Pin;
}> = [
  { kind: "pinning", icon: Pin },
  { kind: "blocking", icon: Lock },
  { kind: "gating", icon: GitBranch },
];

export function PinDialog({
  open,
  onOpenChange,
  packageName,
  provider,
  initialKind,
  initialPattern,
  initialNote,
  onSubmit,
  onRemove,
}: PinDialogProps) {
  const { t } = useLocale();
  const [kind, setKind] = useState<PinKind>(initialKind ?? "pinning");
  const [pattern, setPattern] = useState(initialPattern ?? "");
  const [note, setNote] = useState(initialNote ?? "");
  const [submitting, setSubmitting] = useState(false);

  // Re-prefill whenever the dialog opens for a (possibly different) package.
  useEffect(() => {
    if (open) {
      setKind(initialKind ?? "pinning");
      setPattern(initialPattern ?? "");
      setNote(initialNote ?? "");
    }
  }, [open, initialKind, initialPattern, initialNote, packageName]);

  const patternInvalid = useMemo(
    () => kind === "gating" && !isValidGatingPattern(pattern),
    [kind, pattern],
  );

  const scopedName = provider ? `${provider}:${packageName}` : packageName;

  const handleSubmit = async () => {
    if (patternInvalid) return;
    setSubmitting(true);
    try {
      await onSubmit({
        name: scopedName,
        kind,
        gatedVersionPattern: kind === "gating" ? pattern.trim() : undefined,
        note: note.trim() ? note.trim() : undefined,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async () => {
    if (!onRemove) return;
    setSubmitting(true);
    try {
      await onRemove();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="pin-dialog">
        <DialogHeader>
          <DialogTitle>
            {t("packages.pinDialogTitle", { name: packageName })}
          </DialogTitle>
          <DialogDescription>
            {t("packages.pinDialogDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <RadioGroup
            value={kind}
            onValueChange={(value) => setKind(value as PinKind)}
            className="flex flex-col gap-2"
          >
            {KIND_OPTIONS.map(({ kind: optionKind, icon: Icon }) => (
              <Label
                key={optionKind}
                htmlFor={`pin-kind-${optionKind}`}
                className="flex cursor-pointer items-start gap-3 rounded-md border p-3 hover:bg-accent has-[[data-state=checked]]:border-primary"
              >
                <RadioGroupItem
                  value={optionKind}
                  id={`pin-kind-${optionKind}`}
                  className="mt-0.5"
                />
                <div className="flex flex-col gap-1">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Icon className="h-4 w-4" />
                    {t(`packages.pinKind.${optionKind}`)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(`packages.pinKindDescription.${optionKind}`)}
                  </span>
                </div>
              </Label>
            ))}
          </RadioGroup>

          {kind === "gating" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gating-pattern">
                {t("packages.gatingPattern")}
              </Label>
              <Input
                id="gating-pattern"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder={t("packages.gatingPatternPlaceholder")}
                aria-invalid={patternInvalid}
                data-testid="gating-pattern-input"
              />
              {patternInvalid && pattern.trim() && (
                <p className="text-xs text-destructive">
                  {t("packages.gatingPatternInvalid")}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pin-note">{t("packages.pinNote")}</Label>
            <Textarea
              id="pin-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("packages.pinNotePlaceholder")}
              rows={2}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          {onRemove && (
            <Button
              variant="outline"
              onClick={handleRemove}
              disabled={submitting}
              data-testid="pin-remove-button"
            >
              {t("packages.unpinVersion")}
            </Button>
          )}
          <Button
            onClick={handleSubmit}
            disabled={submitting || patternInvalid}
            data-testid="pin-submit-button"
          >
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("packages.pinConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
