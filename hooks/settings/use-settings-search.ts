'use client';

import { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import {
  SETTINGS_REGISTRY,
  SETTINGS_SECTIONS,
  type SettingDefinition,
  type SettingsSection,
  type SectionDefinition,
} from '@/lib/constants/settings-registry';
import { parseSearchQuery } from '@/lib/settings/search-query';
import type { SettingTag } from '@/types/settings';

export interface SettingsSearchResult {
  setting: SettingDefinition;
  /** 'filter' marks results matched purely by filter tokens (no free text). */
  matchedIn: ('label' | 'description' | 'keywords' | 'filter')[];
}

export interface UseSettingsSearchOptions {
  t: (key: string) => string;
  showAdvanced?: boolean;
  showTauriOnly?: boolean;
  /**
   * Keys whose draft value differs from the saved baseline; powers the
   * @modified filter token. Injected by the page (no store coupling).
   */
  modifiedKeys?: Set<string>;
}

/** Tag check with legacy-flag fallback so mocked/unprocessed definitions work. */
function settingHasTag(setting: SettingDefinition, tag: SettingTag): boolean {
  if (setting.tags?.includes(tag)) return true;
  if (tag === 'advanced') return setting.advanced === true;
  if (tag === 'desktop') return setting.tauriOnly === true;
  return false;
}

export interface UseSettingsSearchReturn {
  query: string;
  setQuery: (query: string) => void;
  results: SettingsSearchResult[];
  matchingSections: Set<SettingsSection>;
  matchingSectionDefinitions: SectionDefinition[];
  isSearching: boolean;
  clearSearch: () => void;
  totalResults: number;
  highlightText: (text: string) => { text: string; highlighted: boolean }[];
}

/**
 * Hook for searching settings items
 * Searches through labels, descriptions, and keywords in both English and Chinese
 */
export function useSettingsSearch({
  t,
  showAdvanced = true,
  showTauriOnly = true,
  modifiedKeys,
}: UseSettingsSearchOptions): UseSettingsSearchReturn {
  const [query, setQuery] = useState('');

  const clearSearch = useCallback(() => {
    setQuery('');
  }, []);

  const parsed = useMemo(() => parseSearchQuery(query), [query]);

  const { results, matchingSections } = useMemo(() => {
    const trimmedQuery = parsed.text.toLowerCase();

    // A filter token alone (e.g. just "@modified") is a valid query.
    if (!trimmedQuery && !parsed.hasFilters) {
      return {
        results: [] as SettingsSearchResult[],
        matchingSections: new Set<SettingsSection>(),
      };
    }

    const searchResults: SettingsSearchResult[] = [];
    const sections = new Set<SettingsSection>();

    for (const setting of SETTINGS_REGISTRY) {
      // Filter based on options
      if (!showAdvanced && setting.advanced) continue;
      if (!showTauriOnly && setting.tauriOnly) continue;

      // Filter-token predicates run before free-text scoring.
      if (parsed.modified && !modifiedKeys?.has(setting.key)) continue;
      if (parsed.tags.length > 0 && !parsed.tags.every((tag) => settingHasTag(setting, tag))) {
        continue;
      }
      if (parsed.sections.length > 0 && !parsed.sections.includes(setting.section)) {
        continue;
      }

      if (!trimmedQuery) {
        // Pure filter query: every predicate-passing setting matches.
        searchResults.push({ setting, matchedIn: ['filter'] });
        sections.add(setting.section);
        continue;
      }

      const matchedIn: ('label' | 'description' | 'keywords')[] = [];

      // Search in translated label
      const label = t(setting.labelKey).toLowerCase();
      if (label.includes(trimmedQuery)) {
        matchedIn.push('label');
      }

      // Search in translated description
      const description = t(setting.descKey).toLowerCase();
      if (description.includes(trimmedQuery)) {
        matchedIn.push('description');
      }

      // Search in keywords (already lowercase in registry)
      if (setting.keywords?.some((kw) => kw.toLowerCase().includes(trimmedQuery))) {
        matchedIn.push('keywords');
      }

      // Also search by key itself
      if (setting.key.toLowerCase().includes(trimmedQuery)) {
        if (!matchedIn.includes('keywords')) {
          matchedIn.push('keywords');
        }
      }

      if (matchedIn.length > 0) {
        searchResults.push({ setting, matchedIn });
        sections.add(setting.section);
      }
    }

    // Sort results: label matches first, then description, then keywords only
    searchResults.sort((a, b) => {
      const score = (r: SettingsSearchResult) =>
        r.matchedIn.includes('label')
          ? 3
          : r.matchedIn.includes('description')
            ? 2
            : r.matchedIn.includes('filter')
              ? 0
              : 1;
      return score(b) - score(a);
    });

    return { results: searchResults, matchingSections: sections };
  }, [parsed, t, showAdvanced, showTauriOnly, modifiedKeys]);

  const matchingSectionDefinitions = useMemo(() => {
    return SETTINGS_SECTIONS.filter((s) => matchingSections.has(s.id)).sort(
      (a, b) => a.order - b.order
    );
  }, [matchingSections]);

  const highlightText = useCallback(
    (text: string): { text: string; highlighted: boolean }[] => {
      // Highlight the residual free text, never the filter tokens themselves.
      const trimmedQuery = parsed.text.trim();
      if (!trimmedQuery) {
        return [{ text, highlighted: false }];
      }

      const parts: { text: string; highlighted: boolean }[] = [];
      const lowerText = text.toLowerCase();
      const lowerQuery = trimmedQuery.toLowerCase();

      let lastIndex = 0;
      let index = lowerText.indexOf(lowerQuery);

      while (index !== -1) {
        // Add non-highlighted part before match
        if (index > lastIndex) {
          parts.push({ text: text.slice(lastIndex, index), highlighted: false });
        }
        // Add highlighted match (preserve original case)
        parts.push({
          text: text.slice(index, index + trimmedQuery.length),
          highlighted: true,
        });
        lastIndex = index + trimmedQuery.length;
        index = lowerText.indexOf(lowerQuery, lastIndex);
      }

      // Add remaining non-highlighted text
      if (lastIndex < text.length) {
        parts.push({ text: text.slice(lastIndex), highlighted: false });
      }

      return parts.length > 0 ? parts : [{ text, highlighted: false }];
    },
    [parsed.text]
  );

  return {
    query,
    setQuery,
    results,
    matchingSections,
    matchingSectionDefinitions,
    isSearching: query.trim().length > 0,
    clearSearch,
    totalResults: results.length,
    highlightText,
  };
}

/**
 * Hook for tracking active section based on scroll position
 */
export function useActiveSection(sectionIds: SettingsSection[]) {
  const [activeSection, setActiveSection] = useState<SettingsSection | null>(
    sectionIds[0] ?? null
  );
  const manualScrollRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (manualScrollRef.current) return;
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visibleEntries.length > 0) {
          const sectionId = visibleEntries[0].target.id.replace('section-', '') as SettingsSection;
          setActiveSection(sectionId);
        }
      },
      { rootMargin: '-10% 0px -80% 0px', threshold: 0 }
    );

    for (const id of sectionIds) {
      const el = document.getElementById(`section-${id}`);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sectionIds]);

  const scrollToSection = useCallback((sectionId: SettingsSection) => {
    const element = document.getElementById(`section-${sectionId}`);
    if (element) {
      manualScrollRef.current = true;
      setActiveSection(sectionId);
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // Re-enable observer after scroll completes
      setTimeout(() => {
        manualScrollRef.current = false;
      }, 600);
    }
  }, []);

  return {
    activeSection,
    setActiveSection,
    scrollToSection,
  };
}
