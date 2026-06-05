'use client';

import { useCallback } from 'react';
import type { UnifiedTool } from '@/hooks/toolbox/use-toolbox';

const DEFAULT_LIMIT = 3;

/** Score a tool against a query using the same 3-tier weighting as useToolbox. */
function scoreTool(tool: UnifiedTool, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  let score = 0;
  if (tool.name.toLowerCase().includes(q)) score += 3;
  if (tool.keywords.some((kw) => kw.includes(q))) score += 2;
  if (tool.description.toLowerCase().includes(q)) score += 1;
  if (score > 0) return score;
  // Loose fallback: token-level prefix overlap so near-miss queries still
  // surface "maybe you were looking for" suggestions.
  const tokens = q.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const prefix = token.slice(0, Math.max(2, Math.floor(token.length / 2)));
    if (!prefix) continue;
    if (
      tool.name.toLowerCase().includes(prefix) ||
      tool.keywords.some((kw) => kw.startsWith(prefix))
    ) {
      score += 1;
    }
  }
  return score;
}

/**
 * Recommendation strategies for toolbox empty states:
 * - similar(query): fuzzy matches for "no search results"
 * - mostUsed(): usage-ranked picks for "no favorites yet"
 * - newest(): recently added tools for "no recent activity"
 */
export function useToolboxRecommendations(
  allTools: UnifiedTool[],
  toolUseCounts: Record<string, number>,
) {
  const similar = useCallback(
    (query: string, limit = DEFAULT_LIMIT): UnifiedTool[] => {
      if (!query.trim()) return [];
      return allTools
        .map((tool) => ({ tool, score: scoreTool(tool, query) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((entry) => entry.tool);
    },
    [allTools],
  );

  const mostUsed = useCallback(
    (limit = DEFAULT_LIMIT): UnifiedTool[] =>
      allTools
        .filter((tool) => (toolUseCounts[tool.id] ?? 0) > 0)
        .sort((a, b) => (toolUseCounts[b.id] ?? 0) - (toolUseCounts[a.id] ?? 0))
        .slice(0, limit),
    [allTools, toolUseCounts],
  );

  const newest = useCallback(
    (limit = DEFAULT_LIMIT): UnifiedTool[] => {
      const newTools = allTools.filter((tool) => tool.isNew);
      const pool = newTools.length > 0 ? newTools : allTools;
      return pool.slice(0, limit);
    },
    [allTools],
  );

  return { similar, mostUsed, newest };
}
