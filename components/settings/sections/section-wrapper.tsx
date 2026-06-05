"use client";

import type { ReactNode } from "react";
import {
  getSectionById,
  type SettingsSection,
} from "@/lib/constants/settings-registry";
import { CollapsibleSection } from "@/components/settings/collapsible-section";
import type { SectionChromeProps } from "./types";

interface SectionWrapperProps extends SectionChromeProps {
  id: SettingsSection;
  children: ReactNode;
  /** Some sections (read-only system info, deep-link cards) don't expose section reset. */
  withReset?: boolean;
  /** Sections that have no draft state to track (system info, onboarding, deep-link). */
  forceNoChanges?: boolean;
  /** Optional data attribute used by onboarding hint targeting. */
  dataHint?: string;
}

/**
 * Renders a CollapsibleSection with metadata sourced from the registry. Centralizes
 * the boilerplate so each section file stays focused on its business content.
 */
export function SectionWrapper({
  id,
  children,
  collapsedSections,
  sectionHasDraftState,
  handleSectionOpenChange,
  handleResetSection,
  t,
  withReset = true,
  forceNoChanges = false,
  dataHint,
}: SectionWrapperProps) {
  const section = getSectionById(id);
  if (!section) return null;

  return (
    <CollapsibleSection
      id={id}
      title={t(section.labelKey)}
      description={t(section.descKey)}
      icon={section.icon}
      open={!collapsedSections.has(id)}
      hasChanges={forceNoChanges ? false : sectionHasDraftState(id)}
      onResetSection={withReset ? handleResetSection : undefined}
      onOpenChange={handleSectionOpenChange}
      t={t}
      {...(dataHint ? { "data-hint": dataHint } : {})}
    >
      {children}
    </CollapsibleSection>
  );
}
