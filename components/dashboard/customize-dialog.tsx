"use client";

import { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { RotateCcw } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";
import {
  useDashboardStore,
  DASHBOARD_STYLE_PRESETS,
  type DashboardPresentationDensity,
  type WidgetDefinition,
} from "@/lib/stores/dashboard";
import { useAppearanceStore } from "@/lib/stores/appearance";
import { DashboardStatusBadge } from "@/components/dashboard/dashboard-primitives";
import { WidgetLibraryList } from "@/components/dashboard/widget-library-list";

const DENSITY_OPTIONS: DashboardPresentationDensity[] = ["compact", "comfortable", "spacious"];

interface CustomizeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CustomizeDialog({ open, onOpenChange }: CustomizeDialogProps) {
  const { t } = useLocale();
  const widgets = useDashboardStore((s) => s.widgets);
  const addWidget = useDashboardStore((s) => s.addWidget);
  const resetToDefault = useDashboardStore((s) => s.resetToDefault);
  const activeStylePresetId = useDashboardStore((s) => s.activeStylePresetId);
  const applyStylePreset = useDashboardStore((s) => s.applyStylePreset);
  const restoreActiveStylePreset = useDashboardStore((s) => s.restoreActiveStylePreset);
  const hasActiveStylePresetDiverged = useDashboardStore((s) => s.hasActiveStylePresetDiverged);
  const presentation = useDashboardStore((s) => s.presentation);
  const setPresentationDensity = useDashboardStore((s) => s.setPresentationDensity);
  const setFollowGlobalDensity = useDashboardStore((s) => s.setFollowGlobalDensity);
  const appearanceDensity = useAppearanceStore((s) => s.interfaceDensity);
  const effectiveDensity = presentation.followGlobalDensity ? appearanceDensity : presentation.density;

  const [selectedCategory, setSelectedCategory] = useState<WidgetDefinition["category"] | "all">("all");

  const uniqueTypeCount = useMemo(
    () => new Set(widgets.map((widget) => widget.type)).size,
    [widgets],
  );

  const handleReset = () => {
    resetToDefault();
    onOpenChange(false);
  };

  const presetCards = useMemo(() => Object.values(DASHBOARD_STYLE_PRESETS), []);
  const isPresetDiverged = hasActiveStylePresetDiverged();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("dashboard.widgets.customizeTitle")}</DialogTitle>
          <DialogDescription>
            {t("dashboard.widgets.customizeDesc")}
          </DialogDescription>
        </DialogHeader>

        <div
          className="rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
          data-testid="dashboard-customize-summary"
        >
          {t("dashboard.widgets.currentLayoutSummary", {
            total: widgets.length,
            types: uniqueTypeCount,
          })}
        </div>

        <div
          className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-3"
          data-testid="dashboard-style-presets-summary"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium">{t("dashboard.stylePresets.currentLabel")}</p>
              <p className="text-xs text-muted-foreground">
                {activeStylePresetId === "custom"
                  ? t("dashboard.stylePresets.custom.description")
                  : t(DASHBOARD_STYLE_PRESETS[activeStylePresetId].descriptionKey)}
              </p>
            </div>
            {isPresetDiverged && (
              <DashboardStatusBadge tone="warning">
                {t("dashboard.stylePresets.diverged")}
              </DashboardStatusBadge>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {presetCards.map((preset) => (
              <div
                key={preset.id}
                className={cn(
                  "rounded-lg border p-3",
                  activeStylePresetId === preset.id && !isPresetDiverged
                    ? "border-primary/60 bg-primary/5"
                    : "bg-background/60",
                )}
                data-testid={`dashboard-style-preset-${preset.id}`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{t(preset.titleKey)}</span>
                    {activeStylePresetId === preset.id && !isPresetDiverged ? (
                      <DashboardStatusBadge tone="success">
                        {t("dashboard.stylePresets.active")}
                      </DashboardStatusBadge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">{t(preset.descriptionKey)}</p>
                </div>
                <Button
                  variant={activeStylePresetId === preset.id ? "outline" : "default"}
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() => applyStylePreset(preset.id)}
                  data-testid={`dashboard-style-preset-apply-${preset.id}`}
                >
                  {t("dashboard.stylePresets.apply")}
                </Button>
              </div>
            ))}
          </div>

          {isPresetDiverged && activeStylePresetId !== "custom" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={restoreActiveStylePreset}
              data-testid="dashboard-style-preset-restore"
            >
              {t("dashboard.stylePresets.restoreActive")}
            </Button>
          ) : null}
        </div>

        <div
          className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-3"
          data-testid="dashboard-density-control"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">{t("dashboard.density.label")}</p>
            <div className="flex items-center gap-2">
              <Label
                htmlFor="dashboard-density-follow-global"
                className="text-xs text-muted-foreground"
              >
                {t("dashboard.density.followGlobal")}
              </Label>
              <Switch
                id="dashboard-density-follow-global"
                checked={presentation.followGlobalDensity ?? false}
                onCheckedChange={(checked) => setFollowGlobalDensity(checked)}
                data-testid="dashboard-density-follow-global"
              />
            </div>
          </div>
          <ToggleGroup
            type="single"
            value={effectiveDensity}
            onValueChange={(value) => {
              if (!value) return;
              if (presentation.followGlobalDensity) {
                setFollowGlobalDensity(false);
              }
              setPresentationDensity(value as DashboardPresentationDensity);
            }}
            variant="outline"
            size="sm"
            disabled={presentation.followGlobalDensity}
            className="justify-start"
          >
            {DENSITY_OPTIONS.map((density) => (
              <ToggleGroupItem
                key={density}
                value={density}
                data-testid={`dashboard-density-option-${density}`}
              >
                {t(`dashboard.density.${density}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <Separator />

        <WidgetLibraryList
          widgets={widgets}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          onAddWidget={addWidget}
          variant="dialog"
          testidPrefix="dashboard-customize"
        />

        <Separator />

        <div className="flex items-center justify-between">
          <Button variant="outline" size="sm" onClick={handleReset} data-testid="dashboard-customize-reset">
            <RotateCcw className="h-4 w-4 mr-1" />
            {t("dashboard.widgets.resetDefault")}
          </Button>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
