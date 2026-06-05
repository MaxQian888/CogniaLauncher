"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check, FolderOpen, Terminal, X } from "lucide-react";
import { isTauri } from "@/lib/tauri";
import type { InstalledVersion, SessionPin } from "@/lib/tauri";
import { useWritablePinSources } from "@/hooks/environments/use-writable-pin-sources";
import { toast } from "sonner";

interface VersionPinningSectionProps {
  envType: string;
  installedVersions: InstalledVersion[];
  currentVersion: string | null;
  onSetGlobal: (version: string) => Promise<void>;
  onSetLocal: (version: string, projectPath: string) => Promise<void>;
  /** Tool-native pin: write the CHOSEN detection source file. */
  onSetLocalIn?: (
    version: string,
    projectPath: string,
    source: string,
  ) => Promise<void>;
  /** Session pin (ephemeral, Cognia-launched processes only). */
  sessionPin?: SessionPin | null;
  onSetSession?: (version: string) => Promise<void>;
  onClearSession?: () => Promise<void>;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export function VersionPinningSection({
  envType,
  installedVersions,
  currentVersion,
  onSetGlobal,
  onSetLocal,
  onSetLocalIn,
  sessionPin,
  onSetSession,
  onClearSession,
  t,
}: VersionPinningSectionProps) {
  const [selectedLocalVersion, setSelectedLocalVersion] = useState("");
  const [localProjectPath, setLocalProjectPath] = useState("");
  const [selectedSource, setSelectedSource] = useState("");
  const [selectedSessionVersion, setSelectedSessionVersion] = useState("");

  const { sources: writableSources, recommended } = useWritablePinSources(
    onSetLocalIn ? envType : "",
    onSetLocalIn ? localProjectPath : "",
  );

  // Pre-select the recommended source whenever the source list refreshes.
  useEffect(() => {
    setSelectedSource(recommended?.source ?? "");
  }, [recommended]);

  const handleSetGlobal = async (version: string) => {
    try {
      await onSetGlobal(version);
      toast.success(
        t("environments.details.globalVersionSet", { version }),
      );
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleSetLocal = async () => {
    if (!localProjectPath || !selectedLocalVersion) return;
    try {
      // Route through the tool-native pin when a specific source is chosen.
      if (onSetLocalIn && selectedSource) {
        await onSetLocalIn(selectedLocalVersion, localProjectPath, selectedSource);
      } else {
        await onSetLocal(selectedLocalVersion, localProjectPath);
      }
      toast.success(t("environments.details.localVersionSet"));
      setLocalProjectPath("");
      setSelectedLocalVersion("");
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleSetSession = async () => {
    if (!onSetSession || !selectedSessionVersion) return;
    try {
      await onSetSession(selectedSessionVersion);
      toast.success(
        t("environments.pin.sessionSet", { version: selectedSessionVersion }),
      );
      setSelectedSessionVersion("");
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleClearSession = async () => {
    if (!onClearSession) return;
    try {
      await onClearSession();
      toast.success(t("environments.pin.sessionCleared"));
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleBrowseFolder = async () => {
    if (!isTauri()) {
      toast.info(t("environments.details.manualPathRequired"));
      return;
    }

    try {
      const dialogModule = await import(
        "@tauri-apps/plugin-dialog"
      ).catch(() => null);
      if (dialogModule?.open) {
        const selected = await dialogModule.open({
          directory: true,
          multiple: false,
          title: t("environments.details.selectProjectFolder"),
        });
        if (selected && typeof selected === "string") {
          setLocalProjectPath(selected);
        }
      } else {
        toast.info(t("environments.details.manualPathRequired"));
      }
    } catch {
      toast.info(t("environments.details.manualPathRequired"));
    }
  };

  return (
    <div className="space-y-4">
      {/* Global Version */}
      <div className="p-4 rounded-lg bg-muted/30 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">
              {t("environments.details.globalVersion")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("environments.details.globalVersionDesc")}
            </p>
          </div>
          <Select
            value={currentVersion || ""}
            onValueChange={handleSetGlobal}
          >
            <SelectTrigger className="w-40 h-9">
              <SelectValue
                placeholder={t("environments.selectVersion")}
              />
            </SelectTrigger>
            <SelectContent>
              {installedVersions.map((v) => (
                <SelectItem key={v.version} value={v.version}>
                  <div className="flex items-center gap-2">
                    {v.is_current && <Check className="h-3 w-3" />}
                    <span className="font-mono">{v.version}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Local Version */}
      <div className="p-4 rounded-lg bg-muted/30 space-y-3">
        <div>
          <p className="text-sm font-medium">
            {t("environments.details.localVersion")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("environments.details.localVersionDesc")}
          </p>
        </div>
        <div className="flex gap-2">
          <Select
            value={selectedLocalVersion}
            onValueChange={setSelectedLocalVersion}
          >
            <SelectTrigger className="w-40 h-9">
              <SelectValue
                placeholder={t("environments.selectVersion")}
              />
            </SelectTrigger>
            <SelectContent>
              {installedVersions.map((v) => (
                <SelectItem key={v.version} value={v.version}>
                  <span className="font-mono">{v.version}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex-1 flex gap-1">
            <Input
              placeholder={t("environments.projectPath")}
              value={localProjectPath}
              onChange={(e) => setLocalProjectPath(e.target.value)}
              className="flex-1 h-9"
            />
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={handleBrowseFolder}
              title={t("environments.details.browseFolder")}
            >
              <FolderOpen className="h-4 w-4" />
            </Button>
          </div>
          <Button
            size="sm"
            onClick={handleSetLocal}
            disabled={!localProjectPath || !selectedLocalVersion}
          >
            {t("environments.setLocal")}
          </Button>
        </div>
        {onSetLocalIn && writableSources.length > 0 && localProjectPath && (
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground shrink-0">
              {t("environments.pin.sourceFile")}
            </p>
            <Select value={selectedSource} onValueChange={setSelectedSource}>
              <SelectTrigger className="h-8 flex-1">
                <SelectValue
                  placeholder={t("environments.pin.sourceFilePlaceholder")}
                />
              </SelectTrigger>
              <SelectContent>
                {writableSources.map((source) => (
                  <SelectItem key={source.source} value={source.source}>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs">{source.source}</span>
                      {source.recommended && (
                        <Badge variant="secondary" className="text-[10px]">
                          {t("environments.pin.recommended")}
                        </Badge>
                      )}
                      {!source.exists && (
                        <Badge variant="outline" className="text-[10px]">
                          {t("environments.pin.willCreate")}
                        </Badge>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Session Version (ephemeral, Cognia-launched processes only) */}
      {onSetSession && (
        <div className="p-4 rounded-lg bg-muted/30 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5" />
                {t("environments.pin.sessionVersion")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("environments.pin.sessionVersionDesc")}
              </p>
            </div>
            {sessionPin && (
              <Badge
                variant="outline"
                className="gap-1 font-mono border-violet-300 dark:border-violet-700 text-violet-700 dark:text-violet-300"
              >
                {sessionPin.version}
                <button
                  type="button"
                  className="ml-0.5 hover:text-destructive"
                  onClick={handleClearSession}
                  aria-label={t("environments.pin.clearSession")}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
          </div>
          <div className="flex gap-2">
            <Select
              value={selectedSessionVersion}
              onValueChange={setSelectedSessionVersion}
            >
              <SelectTrigger className="w-40 h-9">
                <SelectValue placeholder={t("environments.selectVersion")} />
              </SelectTrigger>
              <SelectContent>
                {installedVersions.map((v) => (
                  <SelectItem key={v.version} value={v.version}>
                    <span className="font-mono">{v.version}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              onClick={handleSetSession}
              disabled={!selectedSessionVersion}
            >
              {t("environments.pin.setSession")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
