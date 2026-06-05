"use client";

import { useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  ChevronDown,
  FileCode,
  RefreshCw,
  Variable,
} from "lucide-react";
import {
  useEnvironmentStore,
  type EnvironmentSettings,
} from "@/lib/stores/environment";
import { useEnvironments } from "@/hooks/environments/use-environments";
import { useProjectPath } from "@/hooks/environments/use-auto-version";
import { toast } from "sonner";
import { EnvVarsEditor } from "@/components/environments/shared/env-vars-editor";
import { DetectionFilesList } from "@/components/environments/shared/detection-files-list";
import { AutoSwitchToggle } from "@/components/environments/shared/auto-switch-toggle";
import { cn } from "@/lib/utils";

interface EnvDetailSettingsProps {
  envType: string;
  t: (key: string, params?: Record<string, string | number>) => string;
}

/**
 * Lightweight sub-section header. Doesn't reuse `components/settings/CollapsibleSection`
 * because that component is tied to the `SettingsSection` enum + global settings
 * registry; a detail-page Tab needs simpler chrome without that coupling.
 */
interface SubSectionProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  testId?: string;
  children: React.ReactNode;
}

function SettingsSubSection({
  title,
  description,
  icon,
  defaultOpen = true,
  testId,
  children,
}: SubSectionProps) {
  return (
    <Collapsible defaultOpen={defaultOpen}>
      <Card>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className={cn(
              "w-full text-left rounded-t-xl",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "group",
            )}
            data-testid={testId}
          >
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div className="space-y-1.5 flex-1 min-w-0">
                <CardTitle className="text-base flex items-center gap-2">
                  {icon}
                  {title}
                </CardTitle>
                <CardDescription>{description}</CardDescription>
              </div>
              <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0 mt-1 transition-transform group-data-[state=closed]:rotate-[-90deg]" />
            </CardHeader>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent>{children}</CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

export function EnvDetailSettings({ envType, t }: EnvDetailSettingsProps) {
  const { getEnvSettings } = useEnvironmentStore();
  const { loadEnvSettings, saveEnvSettings, detectVersions } = useEnvironments();
  const { projectPath } = useProjectPath();
  const envSettings = getEnvSettings(envType);

  const loadedRef = useRef(false);

  useEffect(() => {
    if (!loadedRef.current) {
      loadedRef.current = true;
      void loadEnvSettings(envType);
    }
  }, [envType, loadEnvSettings]);

  const updateSettings = async (nextSettings: EnvironmentSettings) => {
    try {
      await saveEnvSettings(envType, nextSettings);
      await detectVersions(projectPath || ".");
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleAddEnvVariable = async (variable: { key: string; value: string; enabled: boolean }) => {
    await updateSettings({
      ...envSettings,
      envVariables: [...envSettings.envVariables, variable],
    });
    toast.success(t("environments.details.envVarAdded"));
  };

  const handleRemoveEnvVariable = async (key: string) => {
    await updateSettings({
      ...envSettings,
      envVariables: envSettings.envVariables.filter((v) => v.key !== key),
    });
  };

  const handleToggleEnvVariable = async (key: string, enabled: boolean) => {
    await updateSettings({
      ...envSettings,
      envVariables: envSettings.envVariables.map((v) =>
        v.key === key ? { ...v, enabled } : v,
      ),
    });
  };

  const handleToggleDetectionFile = async (
    fileName: string,
    enabled: boolean,
  ) => {
    await updateSettings({
      ...envSettings,
      detectionFiles: envSettings.detectionFiles.map((file) =>
        file.fileName === fileName ? { ...file, enabled } : file,
      ),
    });
  };

  const handleToggleAutoSwitch = async (enabled: boolean) => {
    await updateSettings({
      ...envSettings,
      autoSwitch: enabled,
    });
  };

  return (
    <div className="space-y-4">
      <SettingsSubSection
        title={t("environments.detail.settingsSubGeneral")}
        description={t("environments.details.autoSwitchDesc")}
        icon={<RefreshCw className="h-4 w-4" />}
        testId="env-settings-section-general"
      >
        <AutoSwitchToggle
          enabled={envSettings.autoSwitch}
          onToggle={handleToggleAutoSwitch}
          t={t}
        />
      </SettingsSubSection>

      <SettingsSubSection
        title={t("environments.detail.settingsSubEnvVar")}
        description={t("environments.details.envVariablesDesc")}
        icon={<Variable className="h-4 w-4" />}
        testId="env-settings-section-envvar"
      >
        <EnvVarsEditor
          variables={envSettings.envVariables}
          onAdd={handleAddEnvVariable}
          onRemove={handleRemoveEnvVariable}
          onToggle={handleToggleEnvVariable}
          t={t}
        />
      </SettingsSubSection>

      <SettingsSubSection
        title={t("environments.detail.settingsSubDetection")}
        description={t("environments.details.projectDetectionDesc")}
        icon={<FileCode className="h-4 w-4" />}
        testId="env-settings-section-detection"
      >
        <DetectionFilesList
          files={envSettings.detectionFiles}
          onToggle={handleToggleDetectionFile}
          t={t}
        />
      </SettingsSubSection>
    </div>
  );
}
