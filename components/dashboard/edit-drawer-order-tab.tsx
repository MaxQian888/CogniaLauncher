"use client";

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";
import {
  WIDGET_DEFINITIONS,
  useDashboardStore,
  type WidgetConfig,
} from "@/lib/stores/dashboard";
import { DashboardStatusBadge } from "@/components/dashboard/dashboard-primitives";

function SortableRow({ widget }: { widget: WidgetConfig }) {
  const { t } = useLocale();
  const def = WIDGET_DEFINITIONS[widget.type];
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-3 rounded-lg border bg-background/80 p-3 transition-colors",
        isDragging && "z-10 opacity-80 shadow-lg",
        !widget.visible && "opacity-60",
      )}
      data-testid={`edit-drawer-order-row-${widget.id}`}
    >
      <button
        type="button"
        className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing"
        aria-label={t("dashboard.widgets.dragToReorder")}
        data-testid={`edit-drawer-order-handle-${widget.id}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="flex-1 truncate text-sm font-medium">
        {t(def.titleKey)}
      </span>
      <DashboardStatusBadge tone="muted">{widget.size.toUpperCase()}</DashboardStatusBadge>
      {!widget.visible ? (
        <DashboardStatusBadge tone="default">
          {t("dashboard.widgets.hide")}
        </DashboardStatusBadge>
      ) : null}
    </li>
  );
}

export function EditDrawerOrderTab() {
  const { t } = useLocale();
  const widgets = useDashboardStore((s) => s.widgets);
  const reorderWidgets = useDashboardStore((s) => s.reorderWidgets);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = widgets.findIndex((w) => w.id === active.id);
    const newIndex = widgets.findIndex((w) => w.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    reorderWidgets(oldIndex, newIndex);
  };

  if (widgets.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        {t("dashboard.editDrawer.emptyOrder")}
      </p>
    );
  }

  return (
    <ScrollArea className="h-[60vh] pr-3">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={widgets.map((w) => w.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="space-y-2" aria-label={t("dashboard.editDrawer.tabs.order")}>
            {widgets.map((widget) => (
              <SortableRow key={widget.id} widget={widget} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </ScrollArea>
  );
}
