"use client";

import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import { Pin, Lock, GitBranch } from "lucide-react";
import type { PinKindBadgeProps } from "@/types/packages";

const KIND_ICON = {
  pinning: Pin,
  blocking: Lock,
  gating: GitBranch,
} as const;

const KIND_CLASS = {
  pinning:
    "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  blocking: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30",
  gating: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30",
} as const;

export function PinKindBadge({
  kind,
  gatedVersionPattern,
  className,
}: PinKindBadgeProps) {
  const { t } = useLocale();
  const Icon = KIND_ICON[kind];

  const label =
    kind === "gating" && gatedVersionPattern
      ? `${t(`packages.pinKind.${kind}`)} · ${gatedVersionPattern}`
      : t(`packages.pinKind.${kind}`);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          className={cn("gap-1", KIND_CLASS[kind], className)}
          data-testid={`pin-kind-badge-${kind}`}
        >
          <Icon className="h-3 w-3" />
          {label}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>{t(`packages.pinKindDescription.${kind}`)}</TooltipContent>
    </Tooltip>
  );
}
