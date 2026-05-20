"use client";

import { useMemo } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowUpCircle,
  BarChart,
  BarChart3,
  BellRing,
  ChartNoAxesCombined,
  Download,
  DownloadCloud,
  Gauge,
  GitBranch,
  HardDrive,
  History,
  Layers,
  Lock,
  Megaphone,
  Monitor,
  Package,
  PieChart,
  Plus,
  Search,
  ShieldCheck,
  ShieldEllipsis,
  Sparkles,
  SquareTerminal,
  Terminal,
  Variable,
  Wrench,
  Zap,
} from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";
import {
  canAddWidgetType,
  getWidgetTypeCount,
  WIDGET_DEFINITIONS,
  type WidgetType,
  type WidgetDefinition,
  type WidgetConfig,
} from "@/lib/stores/dashboard";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DashboardStatusBadge } from "@/components/dashboard/dashboard-primitives";

const ICON_MAP: Record<string, React.ReactNode> = {
  BarChart3: <BarChart3 className="h-5 w-5" />,
  PieChart: <PieChart className="h-5 w-5" />,
  BarChart: <BarChart className="h-5 w-5" />,
  HardDrive: <HardDrive className="h-5 w-5" />,
  Activity: <Activity className="h-5 w-5" />,
  Monitor: <Monitor className="h-5 w-5" />,
  Download: <Download className="h-5 w-5" />,
  DownloadCloud: <DownloadCloud className="h-5 w-5" />,
  Variable: <Variable className="h-5 w-5" />,
  Search: <Search className="h-5 w-5" />,
  Layers: <Layers className="h-5 w-5" />,
  Package: <Package className="h-5 w-5" />,
  Zap: <Zap className="h-5 w-5" />,
  Terminal: <Terminal className="h-5 w-5" />,
  SquareTerminal: <SquareTerminal className="h-5 w-5" />,
  ShieldCheck: <ShieldCheck className="h-5 w-5" />,
  ArrowUpCircle: <ArrowUpCircle className="h-5 w-5" />,
  Sparkles: <Sparkles className="h-5 w-5" />,
  Wrench: <Wrench className="h-5 w-5" />,
  BellRing: <BellRing className="h-5 w-5" />,
  ChartNoAxesCombined: <ChartNoAxesCombined className="h-5 w-5" />,
  ShieldEllipsis: <ShieldEllipsis className="h-5 w-5" />,
  History: <History className="h-5 w-5" />,
  GitBranch: <GitBranch className="h-5 w-5" />,
  AlertTriangle: <AlertTriangle className="h-5 w-5" />,
  AlertOctagon: <AlertOctagon className="h-5 w-5" />,
  Gauge: <Gauge className="h-5 w-5" />,
  Megaphone: <Megaphone className="h-5 w-5" />,
};

const CATEGORY_IDS: Array<WidgetDefinition["category"] | "all"> = [
  "all",
  "overview",
  "charts",
  "lists",
  "tools",
];

interface WidgetLibraryListProps {
  widgets: WidgetConfig[];
  selectedCategory: WidgetDefinition["category"] | "all";
  onCategoryChange: (category: WidgetDefinition["category"] | "all") => void;
  onAddWidget: (type: WidgetType) => void;
  variant?: "dialog" | "drawer";
  className?: string;
  scrollClassName?: string;
  testidPrefix?: string;
}

export function WidgetLibraryList({
  widgets,
  selectedCategory,
  onCategoryChange,
  onAddWidget,
  variant = "dialog",
  className,
  scrollClassName,
  testidPrefix = "widget-library",
}: WidgetLibraryListProps) {
  const { t } = useLocale();
  const filteredDefinitions = useMemo(() => {
    const defs = Object.values(WIDGET_DEFINITIONS);
    if (selectedCategory === "all") return defs;
    return defs.filter((def) => def.category === selectedCategory);
  }, [selectedCategory]);

  const isDrawer = variant === "drawer";

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <ToggleGroup
        type="single"
        value={selectedCategory}
        onValueChange={(value) => {
          if (value) onCategoryChange(value as WidgetDefinition["category"] | "all");
        }}
        className="flex-wrap justify-start"
        variant="outline"
        size="sm"
      >
        {CATEGORY_IDS.map((cat) => (
          <ToggleGroupItem
            key={cat}
            value={cat}
            data-testid={`${testidPrefix}-category-${cat}`}
          >
            {t(
              cat === "all"
                ? "dashboard.widgets.allCategories"
                : `dashboard.widgets.category${cat.charAt(0).toUpperCase()}${cat.slice(1)}`,
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <ScrollArea
        className={cn(isDrawer ? "h-[60vh] pr-3" : "h-90 pr-4", scrollClassName)}
      >
        <div
          className="space-y-2"
          role="list"
          aria-label={t("dashboard.widgets.customizeTitle")}
        >
          {filteredDefinitions.map((def) => {
            const instanceCount = getWidgetTypeCount(widgets, def.type);
            const isAdded = instanceCount > 0;
            const canAdd = canAddWidgetType(widgets, def.type);
            const isRequired = def.required;

            return (
              <div
                key={def.type}
                role="listitem"
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-3 transition-colors",
                  isAdded ? "bg-muted/50" : "hover:bg-accent/50",
                )}
                data-testid={`${testidPrefix}-item-${def.type}`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  {ICON_MAP[def.icon] ?? <BarChart3 className="h-5 w-5" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-sm">{t(def.titleKey)}</span>
                    {isRequired ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <DashboardStatusBadge
                            tone="warning"
                            className="inline-flex items-center gap-1"
                            data-testid={`${testidPrefix}-required-${def.type}`}
                          >
                            <Lock className="h-3 w-3" />
                            {t("dashboard.widgets.requiredBadge")}
                          </DashboardStatusBadge>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="text-xs">
                          {t("dashboard.widgets.requiredHideTooltip", {
                            name: t(def.titleKey),
                          })}
                        </TooltipContent>
                      </Tooltip>
                    ) : null}
                    <DashboardStatusBadge tone="muted">
                      {t(`dashboard.widgets.category_${def.category}`)}
                    </DashboardStatusBadge>
                    {def.defaultSettings ? (
                      <DashboardStatusBadge
                        tone="warning"
                        data-testid={`${testidPrefix}-configurable-${def.type}`}
                      >
                        {t("dashboard.widgets.configurable")}
                      </DashboardStatusBadge>
                    ) : null}
                    {def.analytics ? (
                      <DashboardStatusBadge
                        tone="default"
                        data-testid={`${testidPrefix}-analytics-${def.type}`}
                      >
                        {t("dashboard.widgets.analyticsCapable")}
                      </DashboardStatusBadge>
                    ) : null}
                    {def.analytics?.supportsSharedRange ? (
                      <DashboardStatusBadge
                        tone="success"
                        data-testid={`${testidPrefix}-shared-scope-${def.type}`}
                      >
                        {t("dashboard.widgets.sharedScope")}
                      </DashboardStatusBadge>
                    ) : null}
                    {instanceCount > 0 ? (
                      <DashboardStatusBadge
                        data-testid={`${testidPrefix}-count-${def.type}`}
                      >
                        x{instanceCount}
                      </DashboardStatusBadge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                    {t(def.descriptionKey)}
                  </p>
                </div>
                <Button
                  variant={isAdded ? "outline" : "default"}
                  size="sm"
                  onClick={() => onAddWidget(def.type)}
                  className="shrink-0"
                  disabled={!canAdd}
                  data-testid={`${testidPrefix}-add-${def.type}`}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  {!canAdd
                    ? t("dashboard.widgets.limitReached")
                    : isAdded
                      ? t("dashboard.widgets.addAnother")
                      : t("common.add")}
                </Button>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
