"use client";

import { Eye, EyeOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";
import {
  canRemoveWidgetById,
  canToggleWidgetVisibilityById,
  WIDGET_DEFINITIONS,
  useDashboardStore,
  type WidgetConfig,
  type WidgetSize,
} from "@/lib/stores/dashboard";
import { DashboardStatusBadge } from "@/components/dashboard/dashboard-primitives";

const SIZE_OPTIONS: WidgetSize[] = ["sm", "md", "lg", "full"];

export function EditDrawerVisibilityTab() {
  const { t } = useLocale();
  const widgets = useDashboardStore((s) => s.widgets);
  const updateWidget = useDashboardStore((s) => s.updateWidget);
  const removeWidget = useDashboardStore((s) => s.removeWidget);
  const toggleWidgetVisibility = useDashboardStore((s) => s.toggleWidgetVisibility);

  return (
    <ScrollArea className="h-[60vh] pr-3">
      <ul
        className="space-y-2"
        aria-label={t("dashboard.editDrawer.tabs.visibility")}
      >
        {widgets.map((widget: WidgetConfig) => {
          const def = WIDGET_DEFINITIONS[widget.type];
          const canRemove = canRemoveWidgetById(widgets, widget.id);
          const canToggle = canToggleWidgetVisibilityById(widgets, widget.id);
          const isRequired = def.required;

          return (
            <li
              key={widget.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-lg border p-3 transition-colors",
                !widget.visible && "bg-muted/30 opacity-70",
              )}
              data-testid={`edit-drawer-visibility-row-${widget.id}`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium truncate">
                    {t(def.titleKey)}
                  </span>
                  {isRequired ? (
                    <DashboardStatusBadge tone="warning">
                      {t("dashboard.widgets.requiredBadge")}
                    </DashboardStatusBadge>
                  ) : null}
                </div>
              </div>
              <ToggleGroup
                type="single"
                value={widget.size}
                onValueChange={(value) => {
                  if (!value) return;
                  updateWidget(widget.id, { size: value as WidgetSize });
                }}
                variant="outline"
                size="sm"
              >
                {SIZE_OPTIONS.map((size) => (
                  <ToggleGroupItem
                    key={size}
                    value={size}
                    disabled={size === "sm" && def.minSize !== "sm"}
                    data-testid={`edit-drawer-size-${widget.id}-${size}`}
                  >
                    {size.toUpperCase()}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => toggleWidgetVisibility(widget.id)}
                    disabled={!canToggle}
                    aria-label={
                      widget.visible
                        ? t("dashboard.widgets.hide")
                        : t("dashboard.widgets.show")
                    }
                    data-testid={`edit-drawer-visibility-toggle-${widget.id}`}
                  >
                    {widget.visible ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  {canToggle
                    ? widget.visible
                      ? t("dashboard.widgets.hide")
                      : t("dashboard.widgets.show")
                    : t("dashboard.widgets.requiredHideTooltip", {
                        name: t(def.titleKey),
                      })}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
                    onClick={() => removeWidget(widget.id)}
                    disabled={!canRemove}
                    aria-label={t("dashboard.widgets.remove")}
                    data-testid={`edit-drawer-remove-${widget.id}`}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  {canRemove
                    ? t("dashboard.widgets.remove")
                    : t("dashboard.widgets.requiredRemoveTooltip", {
                        name: t(def.titleKey),
                      })}
                </TooltipContent>
              </Tooltip>
            </li>
          );
        })}
      </ul>
    </ScrollArea>
  );
}
