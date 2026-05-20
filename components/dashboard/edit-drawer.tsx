"use client";

import { Check } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import {
  useDashboardStore,
  type EditDrawerTab,
  type WidgetDefinition,
} from "@/lib/stores/dashboard";
import { WidgetLibraryList } from "@/components/dashboard/widget-library-list";
import { EditDrawerVisibilityTab } from "@/components/dashboard/edit-drawer-visibility-tab";
import { EditDrawerOrderTab } from "@/components/dashboard/edit-drawer-order-tab";

export function EditDrawer() {
  const { t } = useLocale();
  const isEditMode = useDashboardStore((s) => s.isEditMode);
  const setIsEditMode = useDashboardStore((s) => s.setIsEditMode);
  const activeEditTab = useDashboardStore((s) => s.activeEditTab);
  const setActiveEditTab = useDashboardStore((s) => s.setActiveEditTab);
  const widgetLibraryFilter = useDashboardStore((s) => s.widgetLibraryFilter);
  const setWidgetLibraryFilter = useDashboardStore((s) => s.setWidgetLibraryFilter);
  const widgets = useDashboardStore((s) => s.widgets);
  const addWidget = useDashboardStore((s) => s.addWidget);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setIsEditMode(false);
    }
  };

  return (
    <Sheet open={isEditMode} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        className="sm:max-w-md xl:max-w-lg"
        data-testid="dashboard-edit-drawer"
      >
        <SheetHeader>
          <SheetTitle>{t("dashboard.editDrawer.title")}</SheetTitle>
          <SheetDescription>{t("dashboard.editDrawer.description")}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 min-h-0 overflow-hidden px-4">
          <Tabs
            value={activeEditTab}
            onValueChange={(value) => setActiveEditTab(value as EditDrawerTab)}
            className="flex h-full w-full flex-col"
          >
            <TabsList className="grid grid-cols-3">
              <TabsTrigger value="library" data-testid="dashboard-edit-drawer-tab-library">
                {t("dashboard.editDrawer.tabs.library")}
              </TabsTrigger>
              <TabsTrigger
                value="visibility"
                data-testid="dashboard-edit-drawer-tab-visibility"
              >
                {t("dashboard.editDrawer.tabs.visibility")}
              </TabsTrigger>
              <TabsTrigger value="order" data-testid="dashboard-edit-drawer-tab-order">
                {t("dashboard.editDrawer.tabs.order")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="library" className="mt-4 flex-1 min-h-0 overflow-hidden">
              <WidgetLibraryList
                widgets={widgets}
                selectedCategory={widgetLibraryFilter}
                onCategoryChange={(category) =>
                  setWidgetLibraryFilter(
                    category as WidgetDefinition["category"] | "all",
                  )
                }
                onAddWidget={addWidget}
                variant="drawer"
                testidPrefix="dashboard-edit-drawer-library"
              />
            </TabsContent>

            <TabsContent value="visibility" className="mt-4 flex-1 min-h-0 overflow-hidden">
              <EditDrawerVisibilityTab />
            </TabsContent>

            <TabsContent value="order" className="mt-4 flex-1 min-h-0 overflow-hidden">
              <EditDrawerOrderTab />
            </TabsContent>
          </Tabs>
        </div>

        <SheetFooter>
          <Button
            type="button"
            onClick={() => setIsEditMode(false)}
            data-testid="dashboard-edit-drawer-done"
          >
            <Check className="h-4 w-4" />
            {t("dashboard.editDrawer.done")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
