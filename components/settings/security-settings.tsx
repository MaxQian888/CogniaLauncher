"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle } from "lucide-react";
import { RegistrySection } from "./registry-section";
import type { SettingsDefaults } from "@/types/settings";

interface SecuritySettingsProps {
  localConfig: Record<string, string>;
  onValueChange: (key: string, value: string) => void;
  t: (key: string) => string;
  originalConfig?: Record<string, string>;
  defaults?: SettingsDefaults;
  onResetToDefault?: (key: string) => void;
  onNavigateRelated?: (key: string) => void;
}

/**
 * Registry-driven security rows; the destructive warning stays attached to
 * the allow-HTTP row via the renderAfterRow escape hatch.
 */
export function SecuritySettings({
  localConfig,
  onValueChange,
  t,
  originalConfig,
  defaults,
  onResetToDefault,
  onNavigateRelated,
}: SecuritySettingsProps) {
  const allowHttp = localConfig["security.allow_http"] === "true";

  return (
    <RegistrySection
      section="security"
      className="flex flex-col gap-3"
      localConfig={localConfig}
      errors={{}}
      onChange={onValueChange}
      originalConfig={originalConfig}
      defaults={defaults}
      onResetToDefault={onResetToDefault}
      onNavigateRelated={onNavigateRelated}
      renderAfterRow={(key) =>
        key === "security.allow_http" && allowHttp ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{t("settings.allowHttpWarning")}</AlertDescription>
          </Alert>
        ) : null
      }
      t={t}
    />
  );
}
