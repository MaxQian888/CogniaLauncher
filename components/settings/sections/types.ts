/**
 * Shared types for settings section subcomponents. Each section pulls metadata
 * (title / description / icon) from the registry instead of repeating it.
 *
 * Canonical definitions live in types/settings.ts; re-exported here so the
 * existing `from "@/components/settings/sections/types"` imports keep working.
 */
export type { SectionChromeProps, ConfigBackedSectionProps } from "@/types/settings";
