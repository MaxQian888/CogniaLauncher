/**
 * Settings search query parser — VS Code style filter tokens.
 *
 * Supported tokens (case-insensitive, whitespace separated):
 *   @modified           only settings whose draft differs from the baseline
 *   @advanced           alias for @tag:advanced
 *   @tag:<tag>          filter by SettingTag ('advanced' | 'experimental' | 'desktop')
 *   @section:<id>       filter by section id
 *
 * Unknown tokens (and tokens with unknown values) are left in the residual
 * text so nothing gets silently filtered out.
 */
import type { SettingsSection, SettingTag } from "@/types/settings";
import { SETTINGS_SECTIONS } from "@/lib/constants/settings-registry";

export interface ParsedSettingsSearchQuery {
  /** Residual free-text after extracting filter tokens. */
  text: string;
  /** True when @modified was present. */
  modified: boolean;
  /** Tag filters (deduplicated, declaration order). */
  tags: SettingTag[];
  /** Section filters (deduplicated, declaration order). */
  sections: SettingsSection[];
  /** True when at least one filter token was recognized. */
  hasFilters: boolean;
}

const KNOWN_TAGS: ReadonlySet<string> = new Set<SettingTag>([
  "advanced",
  "experimental",
  "desktop",
]);

const KNOWN_SECTIONS: ReadonlySet<string> = new Set(
  SETTINGS_SECTIONS.map((section) => section.id),
);

export function parseSearchQuery(raw: string): ParsedSettingsSearchQuery {
  const textParts: string[] = [];
  const tags: SettingTag[] = [];
  const sections: SettingsSection[] = [];
  let modified = false;

  for (const token of raw.trim().split(/\s+/)) {
    if (token === "") continue;
    const lower = token.toLowerCase();

    if (lower === "@modified") {
      modified = true;
      continue;
    }
    if (lower === "@advanced") {
      if (!tags.includes("advanced")) tags.push("advanced");
      continue;
    }
    if (lower.startsWith("@tag:")) {
      const tag = lower.slice("@tag:".length);
      if (KNOWN_TAGS.has(tag)) {
        if (!tags.includes(tag as SettingTag)) tags.push(tag as SettingTag);
        continue;
      }
    }
    if (lower.startsWith("@section:")) {
      const section = lower.slice("@section:".length);
      if (KNOWN_SECTIONS.has(section)) {
        if (!sections.includes(section as SettingsSection)) {
          sections.push(section as SettingsSection);
        }
        continue;
      }
    }

    textParts.push(token);
  }

  return {
    text: textParts.join(" "),
    modified,
    tags,
    sections,
    hasFilters: modified || tags.length > 0 || sections.length > 0,
  };
}
