"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocale } from "@/components/providers/locale-provider";
import { useManifest } from "@/hooks/packages/use-manifest";
import { ManifestTrustDialog } from "./manifest-trust-dialog";
import {
  FileText,
  Loader2,
  Download,
  ClipboardCheck,
  PlayCircle,
  Trash2,
  Lock,
  ArrowUpCircle,
  ShieldCheck,
  ShieldQuestion,
} from "lucide-react";
import { toast } from "sonner";
import * as tauri from "@/lib/tauri";
import type {
  CheckEntryStatus,
  ManifestApplyReport,
  ManifestCleanupReport,
  ManifestScope,
  ManifestTrustPrompt,
} from "@/types/manifest";

const STATUS_VARIANT: Record<
  CheckEntryStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  satisfied: "secondary",
  missing: "destructive",
  outdated: "default",
  extraneous: "outline",
  incompatible: "outline",
};

/**
 * Declarative manifest workspace: dump / check / apply / cleanup / lock over
 * cognia.toml + cognia.lock, scoped to the machine (global) or a project dir.
 */
export function ManifestWorkspaceDialog({
  trigger,
}: {
  trigger?: React.ReactNode;
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const {
    scope,
    paths,
    checkReport,
    lockfile,
    profiles,
    busy,
    changeScope,
    refreshPaths,
    dump,
    check,
    apply,
    cleanup,
    update,
    readLock,
    grantTrust,
  } = useManifest({ kind: "global" });

  const [projectDir, setProjectDir] = useState("");

  /** D2: classic JSON export/import (↔ .tool-versions-era package lists). */
  const handleExportClassic = useCallback(async () => {
    try {
      const list = await tauri.manifestExportClassic(scope);
      const { save } = await import("@tauri-apps/plugin-dialog");
      const target = await save({
        defaultPath: "cognia-packages.json",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!target) return;
      const { writeTextFile } = await import("@tauri-apps/plugin-fs");
      await writeTextFile(target, JSON.stringify(list, null, 2));
      toast.success(t("packages.manifest.exportClassicDone"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }, [scope, t]);

  const handleImportClassic = useCallback(async () => {
    try {
      const { open: openDialog } = await import("@tauri-apps/plugin-dialog");
      const selected = await openDialog({
        multiple: false,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!selected || Array.isArray(selected)) return;
      const { readTextFile } = await import("@tauri-apps/plugin-fs");
      const content = await readTextFile(selected);
      await tauri.manifestImportClassic(scope, JSON.parse(content));
      toast.success(t("packages.manifest.importClassicDone"));
      await refreshPaths();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }, [scope, refreshPaths, t]);

  const [includeVersions, setIncludeVersions] = useState(true);
  const [mergeDump, setMergeDump] = useState(false);
  const [respectLock, setRespectLock] = useState(true);
  /** Frozen (CI) mode: fail on any lockfile drift, never re-resolve. */
  const [frozen, setFrozen] = useState(false);
  /** Selected manifest profile overlay ("" = none). */
  const [profile, setProfile] = useState("");
  const [applyReport, setApplyReport] = useState<ManifestApplyReport | null>(null);
  const [cleanupReport, setCleanupReport] = useState<ManifestCleanupReport | null>(null);
  /** Pending trust prompt; non-null opens the trust dialog. */
  const [trustPrompt, setTrustPrompt] = useState<ManifestTrustPrompt | null>(null);
  /** Re-runs the operation that was interrupted by the trust prompt. */
  const [pendingTrustedAction, setPendingTrustedAction] = useState<
    (() => Promise<void>) | null
  >(null);

  useEffect(() => {
    if (open) {
      void refreshPaths();
    }
  }, [open, refreshPaths]);

  const handleScopeKindChange = useCallback(
    async (kind: string) => {
      const next: ManifestScope =
        kind === "project"
          ? { kind: "project", dir: projectDir || "." }
          : { kind: "global" };
      setProfile("");
      await changeScope(next);
    },
    [changeScope, projectDir],
  );

  const effectiveProfile = profile || undefined;

  const handleDump = async () => {
    const manifest = await dump({
      include_versions: includeVersions,
      merge: mergeDump,
    });
    if (manifest) {
      toast.success(
        t("packages.manifest.dumpSuccess", {
          count: manifest.packages.length,
        }),
      );
    }
  };

  const handleApply = async (dryRun: boolean) => {
    const report = await apply({
      // Frozen forbids re-resolution, so it wins over the update toggle.
      update: !respectLock && !frozen,
      dry_run: dryRun,
      profile: effectiveProfile,
      frozen,
    });
    if (report) {
      // Untrusted hooks interrupt the apply before any side effects: surface
      // the trust dialog and re-run the same apply after a grant.
      if (report.trust_required) {
        setTrustPrompt(report.trust_required);
        setPendingTrustedAction(() => () => handleApply(dryRun));
        return;
      }
      setApplyReport(report);
      if (report.hook_failure) {
        toast.error(
          t("packages.manifest.hookFailed", { error: report.hook_failure }),
        );
      } else if (!report.dry_run) {
        toast.success(
          t("packages.manifest.applySuccess", {
            count: report.result?.successful.length ?? 0,
          }),
        );
      }
    }
  };

  const handleCleanup = async (force: boolean) => {
    const report = await cleanup({ force, profile: effectiveProfile });
    if (report) {
      setCleanupReport(report);
      if (!report.dry_run) {
        toast.success(
          t("packages.manifest.cleanupSuccess", {
            count: report.removed.length,
          }),
        );
      }
    }
  };

  const handleUpdate = async (bump: boolean) => {
    const report = await update(bump);
    if (report) {
      if (report.trust_required) {
        setTrustPrompt(report.trust_required);
        setPendingTrustedAction(() => () => handleUpdate(bump));
        return;
      }
      setApplyReport(report);
      if (report.hook_failure) {
        toast.error(
          t("packages.manifest.hookFailed", { error: report.hook_failure }),
        );
      } else {
        toast.success(
          t("packages.manifest.updateSuccess", {
            count: report.result?.successful.length ?? 0,
          }),
        );
      }
    }
  };

  const handleTrustConfirm = async (prompt: ManifestTrustPrompt) => {
    const granted = await grantTrust(prompt.hooks_hash);
    const rerun = pendingTrustedAction;
    setTrustPrompt(null);
    setPendingTrustedAction(null);
    if (granted && rerun) {
      await rerun();
    }
  };

  const handleTrustCancel = () => {
    setTrustPrompt(null);
    setPendingTrustedAction(null);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm" data-testid="manifest-workspace-trigger">
            <FileText className="mr-1.5 h-4 w-4" />
            {t("packages.manifest.title")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        className="flex max-h-[85vh] flex-col overflow-hidden sm:max-w-2xl"
        data-testid="manifest-workspace-dialog"
      >
        <DialogHeader>
          <DialogTitle>{t("packages.manifest.title")}</DialogTitle>
          <DialogDescription>
            {t("packages.manifest.description")}
          </DialogDescription>
        </DialogHeader>

        {/* Scope selector */}
        <div className="flex flex-col gap-2 rounded-md border p-3">
          <div className="flex items-center gap-2">
            <Select value={scope.kind} onValueChange={handleScopeKindChange}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="global">
                  {t("packages.manifest.scopeGlobal")}
                </SelectItem>
                <SelectItem value="project">
                  {t("packages.manifest.scopeProject")}
                </SelectItem>
              </SelectContent>
            </Select>
            {scope.kind === "project" && (
              <Input
                value={projectDir}
                onChange={(e) => setProjectDir(e.target.value)}
                onBlur={() =>
                  void changeScope({ kind: "project", dir: projectDir || "." })
                }
                placeholder={t("packages.manifest.projectDirPlaceholder")}
                className="flex-1"
              />
            )}
            {profiles.length > 0 && (
              <Select
                value={profile || "__none__"}
                onValueChange={(value) =>
                  setProfile(value === "__none__" ? "" : value)
                }
              >
                <SelectTrigger
                  className="w-36"
                  data-testid="manifest-profile-select"
                >
                  <SelectValue placeholder={t("packages.manifest.profileNone")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">
                    {t("packages.manifest.profileNone")}
                  </SelectItem>
                  {profiles.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          {paths && (
            <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
              <span className="break-all">
                {paths.manifest_path}
                {!paths.manifest_exists && ` · ${t("packages.manifest.notCreated")}`}
              </span>
              <span className="break-all">
                {paths.lock_path}
                {!paths.lock_exists && ` · ${t("packages.manifest.notCreated")}`}
              </span>
            </div>
          )}
        </div>

        <Tabs defaultValue="check" className="flex min-h-0 flex-1 flex-col">
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="dump">
              <Download className="mr-1 h-3.5 w-3.5" />
              {t("packages.manifest.tabDump")}
            </TabsTrigger>
            <TabsTrigger value="check">
              <ClipboardCheck className="mr-1 h-3.5 w-3.5" />
              {t("packages.manifest.tabCheck")}
            </TabsTrigger>
            <TabsTrigger value="apply">
              <PlayCircle className="mr-1 h-3.5 w-3.5" />
              {t("packages.manifest.tabApply")}
            </TabsTrigger>
            <TabsTrigger value="cleanup">
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              {t("packages.manifest.tabCleanup")}
            </TabsTrigger>
            <TabsTrigger value="lock">
              <Lock className="mr-1 h-3.5 w-3.5" />
              {t("packages.manifest.tabLock")}
            </TabsTrigger>
          </TabsList>

          {/* Dump */}
          <TabsContent value="dump" className="flex flex-col gap-3 pt-3">
            <p className="text-sm text-muted-foreground">
              {t("packages.manifest.dumpDescription")}
            </p>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="dump-versions"
                  checked={includeVersions}
                  onCheckedChange={(checked) => setIncludeVersions(checked === true)}
                />
                <Label htmlFor="dump-versions">
                  {t("packages.manifest.includeVersions")}
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="dump-merge"
                  checked={mergeDump}
                  onCheckedChange={(checked) => setMergeDump(checked === true)}
                />
                <Label htmlFor="dump-merge">{t("packages.manifest.merge")}</Label>
              </div>
            </div>
            <Button onClick={handleDump} disabled={busy} data-testid="manifest-dump">
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("packages.manifest.dumpAction")}
            </Button>
            <div className="flex items-center gap-2 border-t pt-3">
              <p className="mr-auto text-xs text-muted-foreground">
                {t("packages.manifest.classicDescription")}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleExportClassic()}
                disabled={busy}
                data-testid="manifest-export-classic"
              >
                {t("packages.manifest.exportClassic")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleImportClassic()}
                disabled={busy}
                data-testid="manifest-import-classic"
              >
                {t("packages.manifest.importClassic")}
              </Button>
            </div>
          </TabsContent>

          {/* Check */}
          <TabsContent value="check" className="flex min-h-0 flex-col gap-3 pt-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {t("packages.manifest.checkDescription")}
              </p>
              <Button
                size="sm"
                onClick={() => void check(effectiveProfile)}
                disabled={busy || !paths?.manifest_exists}
                data-testid="manifest-check"
              >
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t("packages.manifest.checkAction")}
              </Button>
            </div>
            {checkReport && (
              <>
                {checkReport.config_hash_matched === false && (
                  <p
                    className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    data-testid="manifest-check-drift"
                  >
                    {t("packages.manifest.driftDetected")}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge variant="secondary">
                    {t("packages.manifest.statSatisfied", { count: checkReport.satisfied })}
                  </Badge>
                  <Badge variant="destructive">
                    {t("packages.manifest.statMissing", { count: checkReport.missing })}
                  </Badge>
                  <Badge>
                    {t("packages.manifest.statOutdated", { count: checkReport.outdated })}
                  </Badge>
                  <Badge variant="outline">
                    {t("packages.manifest.statExtraneous", { count: checkReport.extraneous })}
                  </Badge>
                  <Badge variant="outline">
                    {t("packages.manifest.statIncompatible", { count: checkReport.incompatible })}
                  </Badge>
                </div>
                <ScrollArea className="min-h-0 flex-1 rounded-md border">
                  <div className="flex flex-col gap-1 p-2">
                    {checkReport.entries.map((entry, index) => (
                      <div
                        key={`${entry.provider ?? ""}:${entry.name}:${index}`}
                        className="flex items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-accent"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm">{entry.name}</span>
                          {entry.provider && (
                            <Badge variant="outline" className="shrink-0 text-xs">
                              {entry.provider}
                            </Badge>
                          )}
                          {entry.optional && (
                            <Badge variant="secondary" className="shrink-0 text-xs">
                              {t("packages.manifest.optional")}
                            </Badge>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono text-xs text-muted-foreground">
                            {entry.installed_version ?? "—"}
                            {entry.required_version
                              ? ` / ${entry.required_version}`
                              : ""}
                          </span>
                          <Badge variant={STATUS_VARIANT[entry.status]} className="text-xs">
                            {t(`packages.manifest.status.${entry.status}`)}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </>
            )}
          </TabsContent>

          {/* Apply */}
          <TabsContent value="apply" className="flex flex-col gap-3 pt-3">
            <p className="text-sm text-muted-foreground">
              {t("packages.manifest.applyDescription")}
            </p>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="respect-lock"
                  checked={respectLock || frozen}
                  disabled={frozen}
                  onCheckedChange={(checked) => setRespectLock(checked === true)}
                />
                <Label htmlFor="respect-lock">
                  {t("packages.manifest.respectLock")}
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="manifest-frozen"
                  data-testid="manifest-frozen"
                  checked={frozen}
                  onCheckedChange={(checked) => setFrozen(checked === true)}
                />
                <Label htmlFor="manifest-frozen">
                  {t("packages.manifest.frozen")}
                </Label>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => void handleApply(true)}
                disabled={busy || !paths?.manifest_exists}
                data-testid="manifest-apply-dry"
              >
                {t("packages.manifest.applyDryRun")}
              </Button>
              <Button
                onClick={() => void handleApply(false)}
                disabled={busy || !paths?.manifest_exists}
                data-testid="manifest-apply"
              >
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t("packages.manifest.applyAction")}
              </Button>
              <Button
                variant="outline"
                onClick={() => void handleUpdate(false)}
                disabled={busy || !paths?.manifest_exists}
                data-testid="manifest-update"
              >
                <ArrowUpCircle className="mr-1 h-3.5 w-3.5" />
                {t("packages.manifest.updateAction")}
              </Button>
              <Button
                variant="outline"
                onClick={() => void handleUpdate(true)}
                disabled={busy || !paths?.manifest_exists}
                data-testid="manifest-update-bump"
              >
                {t("packages.manifest.bumpAction")}
              </Button>
            </div>
            {applyReport && (
              <div className="rounded-md border p-3 text-sm">
                <p>
                  {applyReport.dry_run
                    ? t("packages.manifest.applyPlanned", {
                        count: applyReport.planned.length,
                      })
                    : t("packages.manifest.applyDone", {
                        ok: applyReport.result?.successful.length ?? 0,
                        failed: applyReport.result?.failed.length ?? 0,
                      })}
                </p>
                {applyReport.planned.length > 0 && (
                  <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                    {applyReport.planned.join("  ")}
                  </p>
                )}
                {applyReport.environment_errors.length > 0 && (
                  <p className="mt-1 text-xs text-destructive">
                    {applyReport.environment_errors.join("; ")}
                  </p>
                )}
                {(applyReport.environments_skipped?.length ?? 0) > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("packages.manifest.environmentsSkipped", {
                      list: applyReport.environments_skipped.join(", "),
                    })}
                  </p>
                )}
                {applyReport.config_hash_matched === false && (
                  <p
                    className="mt-1 text-xs text-amber-600 dark:text-amber-400"
                    data-testid="manifest-apply-drift"
                  >
                    {t("packages.manifest.driftDetected")}
                  </p>
                )}
                {(applyReport.verifications ?? [])
                  .filter((entry) => !entry.ok)
                  .map((entry, index) => (
                    <p
                      key={index}
                      className="mt-1 text-xs text-destructive"
                      data-testid="manifest-verification-failure"
                    >
                      {t("packages.manifest.verifyFailed", {
                        name: entry.name,
                        reason: entry.reason ?? "",
                      })}
                    </p>
                  ))}
                {(applyReport.custom_installed?.length ?? 0) > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("packages.manifest.customInstalled", {
                      list: (applyReport.custom_installed ?? []).join(", "),
                    })}
                  </p>
                )}
                {(applyReport.custom_errors ?? []).map((error, index) => (
                  <p key={index} className="mt-1 text-xs text-destructive">
                    {error}
                  </p>
                ))}
                {applyReport.hook_failure && (
                  <p
                    className="mt-1 text-xs text-destructive"
                    data-testid="manifest-hook-failure"
                  >
                    {applyReport.hook_failure}
                  </p>
                )}
                {(applyReport.hook_outcomes?.length ?? 0) > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("packages.manifest.hooksRan", {
                      ok: (applyReport.hook_outcomes ?? []).filter(
                        (o) => o.success && !o.skipped,
                      ).length,
                      total: (applyReport.hook_outcomes ?? []).filter(
                        (o) => !o.skipped,
                      ).length,
                    })}
                  </p>
                )}
              </div>
            )}
          </TabsContent>

          {/* Cleanup */}
          <TabsContent value="cleanup" className="flex flex-col gap-3 pt-3">
            <p className="text-sm text-muted-foreground">
              {t("packages.manifest.cleanupDescription")}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => void handleCleanup(false)}
                disabled={busy || !paths?.manifest_exists}
                data-testid="manifest-cleanup-dry"
              >
                {t("packages.manifest.cleanupPreview")}
              </Button>
              <Button
                variant="destructive"
                onClick={() => void handleCleanup(true)}
                disabled={
                  busy ||
                  !paths?.manifest_exists ||
                  !cleanupReport ||
                  cleanupReport.candidates.length === 0
                }
                data-testid="manifest-cleanup-force"
              >
                {t("packages.manifest.cleanupForce")}
              </Button>
            </div>
            {cleanupReport && (
              <ScrollArea className="max-h-[30vh] rounded-md border">
                <div className="flex flex-col gap-1 p-2">
                  {cleanupReport.candidates.length === 0 ? (
                    <p className="p-2 text-sm text-muted-foreground">
                      {t("packages.manifest.cleanupNothing")}
                    </p>
                  ) : (
                    cleanupReport.candidates.map((candidate) => (
                      <div
                        key={`${candidate.provider}:${candidate.name}`}
                        className="flex items-center justify-between gap-2 rounded px-2 py-1.5"
                      >
                        <span className="truncate text-sm">{candidate.name}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {candidate.provider} · {candidate.version}
                        </span>
                      </div>
                    ))
                  )}
                  {cleanupReport.errors.map((error, index) => (
                    <p key={index} className="px-2 text-xs text-destructive">
                      {error}
                    </p>
                  ))}
                </div>
              </ScrollArea>
            )}
          </TabsContent>

          {/* Lock */}
          <TabsContent value="lock" className="flex min-h-0 flex-col gap-3 pt-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {t("packages.manifest.lockDescription")}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void readLock()}
                disabled={busy}
                data-testid="manifest-lock-read"
              >
                {t("packages.manifest.lockRead")}
              </Button>
            </div>
            {lockfile ? (
              <ScrollArea className="min-h-0 flex-1 rounded-md border">
                <div className="flex flex-col gap-1 p-2">
                  <p className="px-2 text-xs text-muted-foreground">
                    {t("packages.manifest.lockGenerated", {
                      by: lockfile.generated_by,
                      at: lockfile.generated_at,
                    })}
                  </p>
                  {lockfile.packages.map((pkg) => (
                    <div
                      key={`${pkg.provider}:${pkg.name}`}
                      className="flex items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-accent"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm">{pkg.name}</span>
                        <Badge variant="outline" className="shrink-0 text-xs">
                          {pkg.provider}
                        </Badge>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-xs">{pkg.version}</span>
                        {pkg.checksum?.sha256 ? (
                          <Badge variant="secondary" className="gap-1 text-xs">
                            <ShieldCheck className="h-3 w-3" />
                            {pkg.checksum_source ?? "sha256"}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-xs text-muted-foreground">
                            <ShieldQuestion className="h-3 w-3" />
                            {t("packages.manifest.noChecksum")}
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("packages.manifest.lockEmpty")}
              </p>
            )}
          </TabsContent>
        </Tabs>

        <ManifestTrustDialog
          prompt={trustPrompt}
          onConfirm={(prompt) => void handleTrustConfirm(prompt)}
          onCancel={handleTrustCancel}
        />
      </DialogContent>
    </Dialog>
  );
}
