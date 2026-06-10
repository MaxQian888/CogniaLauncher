export const TOOLBOX_LIMITS = {
  jsonChars: 500_000,
  converterChars: 300_000,
  numberBaseChars: 4_096,
  regexChars: 200_000,
  regexMatches: 200,
  diffCharsPerInput: 200_000,
  diffLines: 4_000,
  markdownPreviewChars: 120_000,
  cronExpressionChars: 256,
  cronPreviewCount: 20,
  generatorCount: 200,
  /** Max recorded I/O history entries kept per tool (ring buffer). */
  historyPerTool: 50,
  /** Max chars stored per history entry input/output (truncated beyond). */
  historyEntryChars: 20_000,
  /** Max chars scanned by smart-detect before bailing out. */
  detectScanChars: 100_000,
  /** Max input chars accepted via a deep-link URL before falling back to the store. */
  deeplinkChars: 4_000,
} as const;

