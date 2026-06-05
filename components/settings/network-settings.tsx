"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { isTauri } from "@/lib/platform";
import { Info, Loader2, Search, Wifi } from "lucide-react";
import { useProxyTools } from "@/hooks/settings/use-proxy-tools";
import { RegistrySection } from "./registry-section";
import type { SettingsDefaults } from "@/types/settings";

interface NetworkSettingsProps {
  localConfig: Record<string, string>;
  errors: Record<string, string | null>;
  onValueChange: (key: string, value: string) => void;
  t: (key: string) => string;
  originalConfig?: Record<string, string>;
  defaults?: SettingsDefaults;
  onResetToDefault?: (key: string) => void;
  onNavigateRelated?: (key: string) => void;
}

/**
 * Registry-driven network rows plus the bespoke proxy tooling block
 * (system-proxy detection and connection testing, desktop only).
 */
export function NetworkSettings({
  localConfig,
  errors,
  onValueChange,
  t,
  originalConfig,
  defaults,
  onResetToDefault,
  onNavigateRelated,
}: NetworkSettingsProps) {
  const {
    detectLoading,
    detectResult,
    testLoading,
    testResult,
    handleDetectProxy,
    handleTestProxy,
  } = useProxyTools({ localConfig, onValueChange, t });

  return (
    <div className="flex flex-col gap-1">
      <RegistrySection
        section="network"
        localConfig={localConfig}
        errors={errors}
        onChange={onValueChange}
        originalConfig={originalConfig}
        defaults={defaults}
        onResetToDefault={onResetToDefault}
        onNavigateRelated={onNavigateRelated}
        t={t}
      />
      {isTauri() && (
        <>
          <Separator />
          <div className="flex items-center gap-2 px-1 py-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDetectProxy}
              disabled={detectLoading}
            >
              {detectLoading ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1 h-3.5 w-3.5" />}
              {t("settings.detectSystemProxy")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleTestProxy}
              disabled={testLoading || !localConfig["network.proxy"]}
            >
              {testLoading ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Wifi className="mr-1 h-3.5 w-3.5" />}
              {t("settings.testProxyConnection")}
            </Button>
          </div>
          {(detectResult || testResult) && (
            <Alert className="py-2">
              <Info className="h-4 w-4" />
              <AlertDescription className="text-xs">
                {detectResult && <p>{detectResult}</p>}
                {testResult && <p>{testResult}</p>}
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </div>
  );
}
