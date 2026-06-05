"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle, Info } from "lucide-react";
import { RegistrySection } from "./registry-section";
import type { SettingsDefaults } from "@/types/settings";

interface BackupPolicySettingsProps {
  localConfig: Record<string, string>;
  errors: Record<string, string | null>;
  onValueChange: (key: string, value: string) => void;
  t: (key: string) => string;
  originalConfig?: Record<string, string>;
  defaults?: SettingsDefaults;
  onResetToDefault?: (key: string) => void;
  onNavigateRelated?: (key: string) => void;
}

export function getBackupPolicyBoundaryNotes(localConfig: Record<string, string>): string[] {
  const notes: string[] = [];
  const maxBackupsRaw = Number(localConfig["backup.max_backups"] || "10");
  const retentionDaysRaw = Number(localConfig["backup.retention_days"] || "30");
  const intervalHoursRaw = Number(localConfig["backup.auto_backup_interval_hours"] || "24");

  if (maxBackupsRaw === 0) {
    notes.push("Max backups is 0 (backend interprets this as unlimited manual backup count).");
  } else if (maxBackupsRaw > 1000) {
    notes.push("Max backups above 1000 will be clamped to 1000 during cleanup execution.");
  }

  if (retentionDaysRaw === 0) {
    notes.push("Retention days is 0 (backend interprets this as no age limit).");
  } else if (retentionDaysRaw > 3650) {
    notes.push("Retention days above 3650 will be clamped to 3650 during cleanup execution.");
  }

  if (intervalHoursRaw === 0) {
    notes.push("Auto backup interval is 0 (scheduled automatic backup loop is disabled).");
  } else if (intervalHoursRaw > 720) {
    notes.push("Auto backup interval above 720 hours will be clamped to 720 by backend policy.");
  }

  return notes;
}

export function BackupPolicySettings({
  localConfig,
  errors,
  onValueChange,
  t,
  originalConfig,
  defaults,
  onResetToDefault,
  onNavigateRelated,
}: BackupPolicySettingsProps) {
  const policyErrors = [
    errors["backup.auto_backup_interval_hours"],
    errors["backup.max_backups"],
    errors["backup.retention_days"],
  ].filter((value): value is string => Boolean(value));

  const boundaryNotes = getBackupPolicyBoundaryNotes(localConfig);

  return (
    <div className="flex flex-col gap-1">
      {policyErrors.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="text-xs">
            {policyErrors.join(" ")}
          </AlertDescription>
        </Alert>
      )}
      {boundaryNotes.length > 0 && (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertDescription className="text-xs">
            {boundaryNotes.join(" ")}
          </AlertDescription>
        </Alert>
      )}
      <RegistrySection
        section="backup"
        localConfig={localConfig}
        errors={errors}
        onChange={onValueChange}
        originalConfig={originalConfig}
        defaults={defaults}
        onResetToDefault={onResetToDefault}
        onNavigateRelated={onNavigateRelated}
        t={t}
      />
    </div>
  );
}
