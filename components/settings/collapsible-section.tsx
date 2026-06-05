"use client";

import { useState, useCallback } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ChevronDown,
  MoreHorizontal,
  RotateCcw,
  Settings2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SECTION_ICONS, type SettingsSection } from "@/lib/constants/settings-registry";
import type { TranslateFunction } from "@/types/settings";

interface CollapsibleSectionProps {
  id: SettingsSection;
  title: string;
  description: string;
  icon?: string;
  open?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
  hasChanges?: boolean;
  onResetSection?: (sectionId: SettingsSection) => void;
  onOpenChange?: (sectionId: SettingsSection, open: boolean) => void;
  t: TranslateFunction;
  className?: string;
}

/**
 * macOS Sequoia-style flat section. The previous Card-bound chrome was replaced
 * with a thin top divider + plain header so a long settings page reads as a
 * scannable list rather than a stack of boxes. The collapse affordance and
 * reset menu are retained but visually de-emphasized (icon-only).
 */
export function CollapsibleSection({
  id,
  title,
  description,
  icon = "Settings2",
  open,
  defaultOpen = true,
  children,
  hasChanges = false,
  onResetSection,
  onOpenChange,
  t,
  className,
}: CollapsibleSectionProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = typeof open === "boolean";
  const resolvedOpen = isControlled ? open : internalOpen;
  const sectionCardId = `section-${id}`;
  const sectionContentId = `section-${id}-content`;
  const Icon = SECTION_ICONS[icon] || Settings2;

  const handleOpenChange = useCallback(
    (newOpen: boolean) => {
      if (!isControlled) {
        setInternalOpen(newOpen);
      }
      onOpenChange?.(id, newOpen);
    },
    [id, isControlled, onOpenChange],
  );

  const handleResetClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onResetSection?.(id);
    },
    [id, onResetSection],
  );

  return (
    <Collapsible
      open={resolvedOpen}
      onOpenChange={handleOpenChange}
      className={className}
    >
      <section
        id={sectionCardId}
        className="scroll-mt-20 border-t border-border/60 pt-4 first:border-t-0 first:pt-0"
      >
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="group flex w-full cursor-pointer select-none items-start justify-between gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/40"
            aria-controls={sectionContentId}
            aria-expanded={resolvedOpen}
          >
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-center gap-2 text-base font-semibold text-foreground">
                <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>{title}</span>
                {hasChanges && (
                  <Badge variant="secondary" className="text-xs">
                    {t("settings.section.modified")}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {onResetSection && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 opacity-60 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                      onClick={(e) => e.stopPropagation()}
                      aria-label={t("settings.section.moreActions")}
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={handleResetClick}>
                      <RotateCcw className="mr-2 h-4 w-4" />
                      {t("settings.section.resetToDefaults")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <ChevronDown
                className={cn(
                  "h-4 w-4 text-muted-foreground transition-transform duration-200",
                  resolvedOpen && "rotate-180",
                )}
                aria-hidden="true"
              />
            </div>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent id={sectionContentId}>
          <div className="flex flex-col gap-1 px-2 pt-2 pb-1">{children}</div>
        </CollapsibleContent>
      </section>
    </Collapsible>
  );
}
