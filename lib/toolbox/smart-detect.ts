import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { TOOL_DATA_TYPES } from '@/types/toolbox';
import type { DetectionResult, ToolDataType, ToolSuggestion } from '@/types/toolbox';

// Domain types live in types/toolbox.ts per the project's "all domain types live
// in types/" rule; re-exported here for backward-compatible imports.
export type { DetectionResult, ToolSuggestion } from '@/types/toolbox';

/**
 * Smart content detection (DevToys IDataTypeDetector model).
 *
 * `detect()` is a PURE function over a passed-in string — it never reads the
 * clipboard. Clipboard reads happen only behind an explicit user gesture in the
 * UI layer (command palette / "Detect from clipboard" button), which then calls
 * `suggestToolsForInput()`. This keeps detection privacy-safe and unit-testable.
 *
 * Two concerns are kept distinct:
 *  - detection specificity (source): which content type an input most likely IS.
 *  - acceptance widening (target): a tool accepting `base64` also accepts the
 *    url-safe `base64url` variant (see {@link acceptsDataType}).
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const HEX_RE = /^[0-9a-fA-F]+$/;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+={0,2}$/;
const COLOR_HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const COLOR_FN_RE = /^(?:rgb|hsl|oklch|hwb|lab|lch)a?\(/i;
const ISO_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?/;
const YAML_KEY_RE = /^[\w-]+:\s/gm;

function decodeBase64Url(segment: string): string | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    return atob(padded);
  } catch {
    return null;
  }
}

function looksLikeJwt(value: string): boolean {
  if (!JWT_RE.test(value)) return false;
  const header = decodeBase64Url(value.split('.')[0]);
  if (!header) return false;
  try {
    const parsed = JSON.parse(header);
    return typeof parsed === 'object' && parsed !== null && 'alg' in parsed;
  } catch {
    return false;
  }
}

function isValidJson(value: string): boolean {
  const first = value[0];
  if (first !== '{' && first !== '[') return false;
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

function plausibleUnixTimestamp(value: string): boolean {
  if (!/^\d{10}$|^\d{13}$/.test(value)) return false;
  const n = Number(value);
  const ms = value.length === 13 ? n : n * 1000;
  // ~2001-09-09 .. ~2089
  return ms >= 1_000_000_000_000 && ms <= 3_786_825_600_000;
}

const XML_RE = /^<\?xml[\s\S]*\?>|^<([a-zA-Z][\w:-]*)(\s[^>]*)?>[\s\S]*<\/\1>\s*$/;

function looksLikeXml(value: string): boolean {
  return XML_RE.test(value.trim());
}

function looksLikeToml(value: string): boolean {
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
  if (lines.length === 0) return false;
  const hasSection = lines.some((line) => /^\[[\w.\s"'-]+\]$/.test(line));
  const kvLines = lines.filter((line) => /^[\w."'-]+\s*=\s*.+/.test(line));
  return hasSection || kvLines.length >= 2;
}

function looksLikeCsv(value: string): boolean {
  const lines = value.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return false;
  const counts = lines.slice(0, 5).map((line) => (line.match(/,/g) || []).length);
  return counts[0] >= 1 && counts.every((count) => count === counts[0]);
}

/**
 * Detect the likely content type(s) of an input string, most-confident first.
 * Returns [] for empty or over-large input (early bail, see detectScanChars).
 */
export function detect(input: string): DetectionResult[] {
  const value = input.trim();
  if (!value || value.length > TOOLBOX_LIMITS.detectScanChars) return [];

  const results = new Map<ToolDataType, number>();
  const add = (type: ToolDataType, confidence: number) => {
    const prev = results.get(type) ?? 0;
    if (confidence > prev) results.set(type, confidence);
  };

  const singleLine = !/\s/.test(value);

  if (looksLikeJwt(value)) add('jwt', 0.97);
  if (isValidJson(value)) add('json', 0.92);
  if (!results.has('json') && looksLikeXml(value)) add('xml', 0.9);
  if (UUID_RE.test(value)) add('uuid', 0.96);
  if (COLOR_HEX_RE.test(value) || COLOR_FN_RE.test(value)) add('color', 0.9);
  if (/^https?:\/\/\S+$/i.test(value)) add('url', 0.88);
  if (ISO_RE.test(value) && !Number.isNaN(Date.parse(value))) add('iso-datetime', 0.86);
  if (plausibleUnixTimestamp(value)) add('unix-timestamp', 0.72);

  if (singleLine && !results.has('jwt')) {
    const hasUrlSafe = /[-_]/.test(value);
    if (BASE64URL_RE.test(value) && hasUrlSafe && value.length >= 8) add('base64url', 0.6);
    if (BASE64_RE.test(value) && value.length % 4 === 0 && value.length >= 8) add('base64', 0.58);
    if (HEX_RE.test(value) && value.length % 2 === 0 && value.length >= 4 && !plausibleUnixTimestamp(value)) {
      add('hex', 0.5);
    }
  }

  if (results.size === 0) {
    if (looksLikeToml(value)) add('toml', 0.55);
    if (looksLikeCsv(value)) add('csv', 0.5);
    const yamlKeys = value.match(YAML_KEY_RE);
    if (yamlKeys && yamlKeys.length >= 2 && !isValidJson(value)) add('yaml', 0.45);
  }

  // Universal low-confidence fallback so the matcher always has something; the
  // UI thresholds suggestions (default >= 0.5) so plain prose surfaces nothing.
  add('text', 0.1);

  return [...results.entries()]
    .map(([dataType, confidence]) => ({ dataType, confidence }))
    .sort((a, b) => b.confidence - a.confidence);
}

/**
 * Whether a tool's declared `acceptedDataTypes` covers a detected type, applying
 * acceptance widening (a base64 tool also accepts base64url).
 */
/** Runtime guard for externally-provided (e.g. plugin manifest) data-type ids. */
export function isToolDataType(value: string): value is ToolDataType {
  return (TOOL_DATA_TYPES as readonly string[]).includes(value);
}

export function acceptsDataType(
  acceptedDataTypes: readonly ToolDataType[] | undefined,
  detected: ToolDataType,
): boolean {
  if (!acceptedDataTypes || acceptedDataTypes.length === 0) return false;
  if (acceptedDataTypes.includes(detected)) return true;
  if (detected === 'base64url' && acceptedDataTypes.includes('base64')) return true;
  return false;
}

/**
 * Map a detected input to ranked tool suggestions. Each tool is matched against
 * the most-confident detected type it accepts. Suggestions below `minConfidence`
 * are dropped (so plain text / weak signals surface nothing).
 */
export function suggestToolsForInput<
  T extends { id: string; acceptedDataTypes?: ToolDataType[] },
>(input: string, tools: readonly T[], minConfidence = 0.5): ToolSuggestion[] {
  const detected = detect(input).filter((d) => d.confidence >= minConfidence);
  if (detected.length === 0) return [];

  const suggestions: ToolSuggestion[] = [];
  for (const tool of tools) {
    for (const result of detected) {
      if (acceptsDataType(tool.acceptedDataTypes, result.dataType)) {
        suggestions.push({ toolId: tool.id, dataType: result.dataType, confidence: result.confidence });
        break; // best (first) matching type only
      }
    }
  }
  return suggestions.sort((a, b) => b.confidence - a.confidence);
}
