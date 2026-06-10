"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { EnvironmentInfo, DetectedEnvironment } from "@/lib/tauri";
import { isTauri } from "@/lib/tauri";
import * as tauri from "@/lib/tauri";
import { useEnvironmentStore, getLogicalEnvType } from "@/lib/stores/environment";
import { useEnvironmentWorkflow } from "@/hooks/environments/use-environment-workflow";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Download,
  Trash2,
  Check,
  FolderOpen,
  ChevronDown,
  List,
  Settings2,
  Loader2,
  ChevronsUpDown,
  MoreVertical,
  ArrowUpCircle,
  RefreshCw,
  Package,
  AlertTriangle,
  Terminal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useLocale } from "@/components/providers/locale-provider";
import { UpdateCheckerCard } from "@/components/environments/update-checker";
import { EolBadge } from "@/components/environments/eol-badge";
import { DetectedVersionBadge } from "@/components/environments/detected-version-badge";
import { EnvironmentWorkflowBanner } from "@/components/environments/environment-workflow-banner";
import { formatSize, cn } from "@/lib/utils";
import { isDetectedVersionCompatible } from "@/lib/environment-detection";
import { LanguageIcon } from "@/components/provider-management/provider-icon";
import { LANGUAGES } from "@/lib/constants/environments";
import type { ProviderOption } from "@/types/environments";

interface EnvironmentCardProps {
  env: EnvironmentInfo;
  detectedVersion?: DetectedEnvironment | null;
  onInstall?: (version: string, providerId?: string) => Promise<void>;
  onUninstall?: (version: string) => Promise<void>;
  onSetGlobal?: (version: string) => Promise<void>;
  onSetLocal?: (version: string, projectPath: string) => Promise<void>;
  loading?: boolean;
  availableProviders?: ProviderOption[];
  onProviderChange?: (providerId: string) => void;
  selectedProviderId?: string;
  projectPath?: string | null;
}

export function EnvironmentCard({
  env,
  detectedVersion,
  onInstall,
  onUninstall,
  onSetGlobal,
  onSetLocal,
  loading,
  availableProviders = [],
  onProviderChange,
  selectedProviderId,
  projectPath,
}: EnvironmentCardProps) {
  const { t } = useLocale();
  const router = useRouter();
  const openVersionBrowser = useEnvironmentStore((s) => s.openVersionBrowser);
  const updateResult = useEnvironmentStore(
    (s) => s.updateCheckResults[env.env_type],
  );
  const availableVersions = useEnvironmentStore((s) => s.availableVersions);
  const { syncWorkflowContext } = useEnvironmentWorkflow();
  const [customVersion, setCustomVersion] = useState("");
  const [localProjectPath, setLocalProjectPath] = useState("");
  const [isInstalling, setIsInstalling] = useState(false);
  const [selectedLocalVersion, setSelectedLocalVersion] = useState("");
  const [settingGlobalVersion, setSettingGlobalVersion] = useState<string | null>(null);
  const [selectedUninstall, setSelectedUninstall] = useState<string | null>(
    null,
  );

  const currentProviderId =
    selectedProviderId || env.provider_id || env.env_type;

  const logicalType = getLogicalEnvType(env.env_type);
  const langInfo = LANGUAGES.find((l) => l.id === logicalType);

  // Session pin mirror (ephemeral, backend store is the source of truth)
  const sessionPin = useEnvironmentStore((s) => s.sessionPins[logicalType] ?? null);
  const clearSessionPinFromStore = useEnvironmentStore((s) => s.clearSessionPin);
  const handleClearSessionPin = async () => {
    try {
      await tauri.envUnsetSession(logicalType);
      clearSessionPinFromStore(logicalType);
      toast.success(t("environments.pin.sessionCleared"));
    } catch (err) {
      toast.error(String(err));
    }
  };

  // Risk flags for installed versions — sourced from the version-browser cache
  // (`availableVersions[envType::providerId]`). If the user hasn't opened the
  // browser yet the map is empty and no risk badges are shown; we deliberately
  // do NOT trigger a fetch here to keep the card render side-effect free.
  const versionRiskMap = (() => {
    const compositeKey = `${env.env_type}::${currentProviderId}`;
    const versions =
      availableVersions[compositeKey]
      ?? availableVersions[env.env_type]
      ?? availableVersions[env.provider_id]
      ?? [];
    const map = new Map<string, { deprecated: boolean; yanked: boolean }>();
    for (const v of versions) {
      if (v.deprecated || v.yanked) {
        map.set(v.version, {
          deprecated: Boolean(v.deprecated),
          yanked: Boolean(v.yanked),
        });
      }
    }
    return map;
  })();

  const handleViewDetails = () => {
    syncWorkflowContext(logicalType, {
      origin: "overview",
      returnHref: "/environments",
      projectPath: projectPath || null,
      providerId: currentProviderId,
    });
  };

  const handleInstall = async (version: string) => {
    if (!onInstall) return;
    setIsInstalling(true);
    try {
      await onInstall(version, currentProviderId);
      setCustomVersion("");
      toast.success(
        t("environments.toast.installing", { type: env.env_type, version }),
      );
    } catch (err) {
      toast.error(
        t("environments.toast.installFailed", { error: String(err) }),
      );
    } finally {
      setIsInstalling(false);
    }
  };

  const handleUninstall = async (version: string) => {
    if (!onUninstall) return;
    try {
      await onUninstall(version);
      toast.success(
        t("environments.toast.uninstalled", { type: env.env_type, version }),
      );
    } catch (err) {
      toast.error(
        t("environments.toast.uninstallFailed", { error: String(err) }),
      );
    }
    setSelectedUninstall(null);
  };

  const handleSetGlobal = async (version: string) => {
    if (!onSetGlobal || settingGlobalVersion) return;
    setSettingGlobalVersion(version);
    try {
      await onSetGlobal(version);
      toast.success(
        t("environments.toast.globalSet", { type: env.env_type, version }),
      );
    } catch (err) {
      toast.error(t("environments.toast.globalFailed", { error: String(err) }));
    } finally {
      setSettingGlobalVersion(null);
    }
  };

  const handleSetLocal = async () => {
    const versionToSet = selectedLocalVersion || env.current_version;
    if (!onSetLocal || !localProjectPath || !versionToSet) return;
    try {
      await onSetLocal(versionToSet, localProjectPath);
      toast.success(
        t("environments.toast.localSet", { path: localProjectPath }),
      );
      setLocalProjectPath("");
    } catch (err) {
      toast.error(t("environments.toast.localFailed", { error: String(err) }));
    }
  };

  const handleBrowseFolder = async () => {
    if (!isTauri()) return;
    try {
      const dialogModule = await import("@tauri-apps/plugin-dialog").catch(() => null);
      if (dialogModule?.open) {
        const selected = await dialogModule.open({
          directory: true,
          multiple: false,
          title: t("environments.details.selectProjectFolder"),
        });
        if (selected && typeof selected === "string") {
          setLocalProjectPath(selected);
        }
      }
    } catch {
      // Fallback: user types path manually
    }
  };

  // ---- Primary CTA computation ----
  // Centralises the "what's the most useful single action right now?" logic so
  // the header has one obvious button instead of three competing flows.
  type PrimaryAction = {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    variant?: "default" | "outline" | "secondary";
  };

  const hasInstalled = env.installed_versions.length > 0;
  const hasUpdate = Boolean(updateResult?.isOutdated && updateResult?.latestVersion);
  const detectedMismatch = Boolean(
    detectedVersion?.version
      && env.current_version
      && detectedVersion.version !== env.current_version,
  );
  // Project pin detected but NO compatible version installed at all
  const pinnedMissing = Boolean(
    detectedVersion?.version
      && detectedVersion.source_type !== "global"
      && !env.installed_versions.some((v) =>
        isDetectedVersionCompatible(v.version, detectedVersion.version),
      ),
  );

  const navigateDetails = () => {
    handleViewDetails();
    router.push(`/environments/${logicalType}`);
  };

  let primaryAction: PrimaryAction;
  if (pinnedMissing && detectedVersion) {
    // One-click install for the pinned-but-missing version (prompt mode of
    // auto-install; silent mode handles this in useAutoVersionSwitch).
    primaryAction = {
      label: t("environments.card.primaryActionInstallPinned", {
        version: detectedVersion.version,
      }),
      icon: Download,
      onClick: () => handleInstall(detectedVersion.version),
    };
  } else if (detectedMismatch && detectedVersion) {
    primaryAction = {
      label: t("environments.card.primaryActionSwitch", {
        version: detectedVersion.version,
      }),
      icon: RefreshCw,
      onClick: () => handleInstall(detectedVersion.version),
    };
  } else if (hasUpdate && updateResult?.latestVersion) {
    primaryAction = {
      label: t("environments.card.primaryActionUpdate", {
        version: updateResult.latestVersion,
      }),
      icon: ArrowUpCircle,
      onClick: () => handleInstall(updateResult.latestVersion!),
    };
  } else if (!hasInstalled) {
    primaryAction = {
      label: t("environments.card.primaryActionInstall"),
      icon: Download,
      onClick: () => handleInstall("latest"),
    };
  } else {
    primaryAction = {
      label: t("environments.card.primaryActionManage"),
      icon: Settings2,
      onClick: navigateDetails,
      variant: "outline",
    };
  }

  const PrimaryIcon = primaryAction.icon;

  return (
      <Card className={cn(loading && "opacity-70", langInfo?.color)}>
        {/* Card Header with detected version badge */}
        <div className="p-5 space-y-3">
          {/* Detected Version Badge */}
          {detectedVersion && (
            <DetectedVersionBadge
              version={detectedVersion.version}
              source={detectedVersion.source}
              sourceType={detectedVersion.source_type}
              sourcePath={detectedVersion.source_path}
              candidates={detectedVersion.candidates}
              currentVersion={env.current_version}
              t={t}
            />
          )}
          {/* Session Pin Badge (ephemeral override for Cognia-launched processes) */}
          {sessionPin && (
            <Badge
              variant="outline"
              className="gap-1 font-mono text-[10px] border-violet-300 dark:border-violet-700 text-violet-700 dark:text-violet-300"
            >
              <Terminal className="h-3 w-3" />
              {t("environments.pin.sessionBadge")}: {sessionPin.version}
              <button
                type="button"
                className="ml-0.5 hover:text-destructive"
                onClick={handleClearSessionPin}
                aria-label={t("environments.pin.clearSession")}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          <EnvironmentWorkflowBanner
            envType={logicalType}
            projectPath={projectPath}
            providerLabel={
              availableProviders.find((provider) => provider.id === currentProviderId)?.name
              || env.provider
            }
            t={t}
          />

          {/* Title Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <LanguageIcon languageId={logicalType} size={20} />
                <h3 className="text-lg font-semibold">{langInfo?.name || env.env_type}</h3>
                {env.available ? (
                  <Badge variant="default" className="text-xs">
                    {t("environments.available")}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs">
                    {t("environments.notInstalled")}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>{t("environments.provider")}:</span>
                {availableProviders.length > 1 && onProviderChange ? (
                  <Select
                    value={currentProviderId}
                    onValueChange={onProviderChange}
                  >
                    <SelectTrigger className="h-6 w-auto gap-1 px-2 py-0 text-xs font-medium bg-muted border-0">
                      <SelectValue />
                      <ChevronDown className="h-3 w-3" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableProviders.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-muted text-xs font-medium">
                    {env.provider}
                  </span>
                )}
              </div>
            </div>

            {/* Current Version Badge */}
            {env.current_version && (
              <div className="text-right shrink-0 max-w-45">
                <div className="inline-flex items-center px-3 py-1.5 rounded-md border bg-background max-w-full">
                  <span className="font-mono text-base font-medium truncate">
                    {env.current_version}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("environments.currentVersion")}
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <EolBadge envType={env.env_type} version={env.current_version} compact t={t} />
                  <UpdateCheckerCard env={env} compact t={t} />
                </div>
              </div>
            )}
          </div>
        </div>

        <CardContent className="pt-0 space-y-4">
          {env.installed_versions.length > 0 && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">
                {t("environments.installedVersions")}
              </Label>
              <div className="flex flex-wrap gap-2">
                {env.installed_versions.map((v) => {
                  const risk = versionRiskMap.get(v.version);
                  const isDeprecated = Boolean(risk?.deprecated);
                  const isYanked = Boolean(risk?.yanked);
                  return (
                  <Tooltip key={v.version}>
                    <TooltipTrigger asChild>
                      <Badge
                        variant={v.is_current ? "default" : "secondary"}
                        className={cn(
                          "cursor-pointer hover:opacity-80 transition-opacity gap-1",
                          settingGlobalVersion && "pointer-events-none opacity-50",
                          // Visual style mirrors version-browser-panel.tsx
                          // (lines 334-344) so risk markers feel native to
                          // both surfaces.
                          isDeprecated && !isYanked &&
                            "border border-amber-400 dark:border-amber-700 opacity-70",
                          isYanked &&
                            "border border-destructive opacity-50",
                        )}
                        onClick={() => handleSetGlobal(v.version)}
                        data-risk={isYanked ? "yanked" : isDeprecated ? "deprecated" : undefined}
                      >
                        {settingGlobalVersion === v.version ? (
                          <Loader2 className="h-3 w-3 mr-0.5 animate-spin" />
                        ) : v.is_current ? (
                          <Check className="h-3 w-3 mr-0.5" />
                        ) : null}
                        {(isDeprecated || isYanked) && (
                          <AlertTriangle
                            className={cn(
                              "h-3 w-3",
                              isYanked
                                ? "text-destructive"
                                : "text-amber-600 dark:text-amber-400",
                            )}
                          />
                        )}
                        {v.version}
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent>
                      <div className="text-xs space-y-0.5">
                        {isYanked && (
                          <p className="font-medium text-destructive">
                            {t("environments.versionBrowser.yanked")}
                          </p>
                        )}
                        {isDeprecated && !isYanked && (
                          <p className="font-medium text-amber-600 dark:text-amber-400">
                            {t("environments.versionBrowser.deprecated")}
                          </p>
                        )}
                        <p>
                          {t("environments.tooltip.size")} {formatSize(v.size)}
                        </p>
                        {v.installed_at && (
                          <p>
                            {t("environments.tooltip.installedAt")}{" "}
                            {new Date(v.installed_at).toLocaleDateString()}
                          </p>
                        )}
                        <p className="text-muted-foreground">
                          {t("environments.setGlobal")}
                        </p>
                      </div>
                    </TooltipContent>
                  </Tooltip>
                  );
                })}
              </div>
            </div>
          )}

          <Collapsible defaultOpen={false} className="space-y-3">
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-between -mx-2 px-2 h-8 text-xs text-muted-foreground"
                data-testid="env-card-advanced-toggle"
              >
                <span>{t("environments.card.advancedOptions")}</span>
                <ChevronsUpDown className="h-3.5 w-3.5" />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4">
          <div className="space-y-3">
            <Label className="text-sm font-medium">
              {t("environments.installNewVersion")}
            </Label>
            <div className="flex gap-2">
              <Select
                onValueChange={handleInstall}
                disabled={isInstalling || loading}
              >
                <SelectTrigger className="w-35">
                  <SelectValue placeholder={t("environments.quickInstall")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="latest">
                    {t("environments.latest")}
                  </SelectItem>
                  <SelectItem value="lts">{t("environments.lts")}</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex gap-1 flex-1">
                <Input
                  placeholder={t("environments.versionPlaceholder")}
                  value={customVersion}
                  onChange={(e) => setCustomVersion(e.target.value)}
                  className="flex-1"
                  disabled={isInstalling || loading}
                />
                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => {
                    if (customVersion) handleInstall(customVersion);
                  }}
                  disabled={!customVersion || isInstalling || loading}
                >
                  <Download className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          {env.installed_versions.length > 0 && (
            <div className="space-y-3">
              <Label className="text-sm font-medium">
                {t("environments.uninstallVersion")}
              </Label>
              <div className="flex gap-2">
                <Select
                  value={selectedUninstall || ""}
                  onValueChange={setSelectedUninstall}
                  disabled={loading}
                >
                  <SelectTrigger className="w-45">
                    <SelectValue
                      placeholder={t("environments.selectVersion")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {env.installed_versions.map((v) => (
                      <SelectItem key={v.version} value={v.version}>
                        {v.version}{" "}
                        {v.is_current &&
                          `(${t("environments.currentVersion").toLowerCase()})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="destructive"
                      size="icon"
                      disabled={!selectedUninstall || loading}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t("common.confirm")}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {t("common.uninstall")} {env.env_type}{" "}
                        {selectedUninstall}?
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>
                        {t("common.cancel")}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() =>
                          selectedUninstall &&
                          handleUninstall(selectedUninstall)
                        }
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        {t("common.uninstall")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          )}

          {onSetLocal && env.installed_versions.length > 0 && (
            <div className="space-y-3 pt-3 border-t">
              <Label className="text-sm font-medium">
                {t("environments.setLocalVersion")}
              </Label>
              <div className="flex gap-2">
                <Select
                  value={selectedLocalVersion || env.current_version || ""}
                  onValueChange={setSelectedLocalVersion}
                  disabled={loading}
                >
                  <SelectTrigger className="w-32.5">
                    <SelectValue placeholder={t("environments.selectVersion")} />
                  </SelectTrigger>
                  <SelectContent>
                    {env.installed_versions.map((v) => (
                      <SelectItem key={v.version} value={v.version}>
                        {v.version}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex-1 flex gap-1">
                  <Input
                    placeholder={t("environments.projectPath")}
                    value={localProjectPath}
                    onChange={(e) => setLocalProjectPath(e.target.value)}
                    className="flex-1"
                    disabled={loading}
                  />
                  {isTauri() && (
                    <Button
                      variant="outline"
                      size="icon"
                      className="shrink-0"
                      onClick={handleBrowseFolder}
                      title={t("environments.details.selectProjectFolder")}
                    >
                      <FolderOpen className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <Button
                  variant="outline"
                  onClick={handleSetLocal}
                  disabled={
                    !localProjectPath || !(selectedLocalVersion || env.current_version) || loading
                  }
                >
                  {t("environments.setLocal")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("environments.createVersionFile", {
                  type: env.env_type.toLowerCase(),
                })}
              </p>
            </div>
          )}
            </CollapsibleContent>
          </Collapsible>

          {/* Primary CTA + overflow menu */}
          <div className="flex gap-2 pt-3 border-t">
            <Button
              size="sm"
              variant={primaryAction.variant ?? "default"}
              className="flex-1 gap-2"
              onClick={primaryAction.onClick}
              disabled={isInstalling || loading}
              data-testid="env-card-primary-cta"
            >
              <PrimaryIcon className="h-4 w-4" />
              <span className="truncate">{primaryAction.label}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("environments.card.moreActions")}
                  data-testid="env-card-more-actions"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-50">
                <DropdownMenuItem onClick={() => openVersionBrowser(env.env_type)}>
                  <List className="h-4 w-4 mr-2" />
                  {t("environments.browseVersions")}
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`/environments/${logicalType}`} onClick={handleViewDetails}>
                    <Settings2 className="h-4 w-4 mr-2" />
                    {t("environments.viewDetails")}
                  </Link>
                </DropdownMenuItem>
                {hasInstalled && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => handleInstall("latest")}
                      disabled={isInstalling}
                    >
                      <Download className="h-4 w-4 mr-2" />
                      {t("environments.latest")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleInstall("lts")}
                      disabled={isInstalling}
                    >
                      <Package className="h-4 w-4 mr-2" />
                      {t("environments.lts")}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardContent>
      </Card>
  );
}
