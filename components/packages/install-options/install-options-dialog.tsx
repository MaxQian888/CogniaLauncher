"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocale } from "@/components/providers/locale-provider";
import { useInstallOptions } from "@/hooks/packages/use-install-options";
import { InstallOptionsFields } from "./install-options-fields";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import type { PackageInstallOptions } from "@/types/tauri";
import type { InstallOptionsDialogProps } from "@/types/packages";

const EMPTY_OPTIONS: PackageInstallOptions = {};

/**
 * Per-package install options dialog with two layers:
 * - Package tab: options for this (provider, package) pair
 * - Provider defaults tab: options applied to every package of the provider
 */
export function InstallOptionsDialog({
  open,
  onOpenChange,
  provider,
  packageName,
}: InstallOptionsDialogProps) {
  const { t } = useLocale();
  const { getOptions, setOptions, resetOptions } = useInstallOptions();

  const [activeTab, setActiveTab] = useState<string>(
    packageName ? "package" : "provider",
  );
  const [packageOptions, setPackageOptions] =
    useState<PackageInstallOptions>(EMPTY_OPTIONS);
  const [providerOptions, setProviderOptions] =
    useState<PackageInstallOptions>(EMPTY_OPTIONS);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  // Bumped after every async load so the fields remount with fresh local state
  // (custom-args inputs keep raw text locally).
  const [loadGeneration, setLoadGeneration] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const view = await getOptions(provider, packageName);
      if (view) {
        setPackageOptions(view.package_override ?? EMPTY_OPTIONS);
        setProviderOptions(view.provider_defaults ?? EMPTY_OPTIONS);
      }
      setLoadGeneration((generation) => generation + 1);
    } finally {
      setLoading(false);
    }
  }, [getOptions, provider, packageName]);

  useEffect(() => {
    if (open) {
      setActiveTab(packageName ? "package" : "provider");
      void load();
    }
  }, [open, packageName, load]);

  const handleSave = async () => {
    setSaving(true);
    try {
      let ok = true;
      if (packageName) {
        ok = await setOptions(packageOptions, provider, packageName);
      }
      if (ok) {
        ok = await setOptions(providerOptions, provider);
      }
      if (ok) {
        toast.success(t("packages.installOptionsSaved"));
        onOpenChange(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const isPackageTab = activeTab === "package" && packageName;
      await resetOptions(provider, isPackageTab ? packageName : undefined);
      if (isPackageTab) {
        setPackageOptions(EMPTY_OPTIONS);
      } else {
        setProviderOptions(EMPTY_OPTIONS);
      }
      toast.success(t("packages.installOptionsReset"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto sm:max-w-lg"
        data-testid="install-options-dialog"
      >
        <DialogHeader>
          <DialogTitle>
            {packageName
              ? t("packages.installOptionsTitle", { name: packageName })
              : t("packages.installOptionsProviderTitle", { name: provider })}
          </DialogTitle>
          <DialogDescription>
            {t("packages.installOptionsDescription")}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : packageName ? (
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="package">
                {t("packages.installOptionsTabPackage")}
              </TabsTrigger>
              <TabsTrigger value="provider">
                {t("packages.installOptionsTabProviderDefaults")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="package" className="pt-3">
              <InstallOptionsFields
                key={`package-${loadGeneration}`}
                value={packageOptions}
                onChange={setPackageOptions}
                showOverridesSwitch
              />
            </TabsContent>
            <TabsContent value="provider" className="pt-3">
              <InstallOptionsFields
                key={`provider-${loadGeneration}`}
                value={providerOptions}
                onChange={setProviderOptions}
              />
            </TabsContent>
          </Tabs>
        ) : (
          <InstallOptionsFields
            key={`provider-only-${loadGeneration}`}
            value={providerOptions}
            onChange={setProviderOptions}
          />
        )}

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={handleReset}
            disabled={saving || loading}
            data-testid="install-options-reset"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            {t("packages.installOptionsResetAction")}
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || loading}
            data-testid="install-options-save"
          >
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
