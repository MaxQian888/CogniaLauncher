"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocale } from "@/components/providers/locale-provider";
import { RotateCw, ShieldCheck, MonitorPlay, ShieldOff } from "lucide-react";
import type { RetryMode } from "@/types/operations";

const RETRY_MODES: Array<{ mode: RetryMode; icon: typeof RotateCw }> = [
  { mode: "retry", icon: RotateCw },
  { mode: "retry_as_admin", icon: ShieldCheck },
  { mode: "retry_interactive", icon: MonitorPlay },
  { mode: "retry_skip_integrity", icon: ShieldOff },
];

/** Retry-mode picker shown on failed/canceled/interrupted operations. */
export function OperationRetryMenu({
  operationId,
  onRetry,
}: {
  operationId: string;
  onRetry: (id: string, mode: RetryMode) => void;
}) {
  const { t } = useLocale();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          data-testid={`operation-retry-${operationId}`}
        >
          <RotateCw className="mr-1 h-3.5 w-3.5" />
          {t("packages.operationRetry")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {RETRY_MODES.map(({ mode, icon: Icon }) => (
          <DropdownMenuItem
            key={mode}
            onClick={() => onRetry(operationId, mode)}
            data-testid={`retry-mode-${mode}`}
          >
            <Icon className="h-4 w-4" />
            {t(`packages.retryMode.${mode}`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
