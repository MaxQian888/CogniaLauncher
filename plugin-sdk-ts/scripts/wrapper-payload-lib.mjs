// Statically extract, per host function, the top-level JSON keys that each TS
// wrapper serializes into its `callHost` / `callHostJson` input. Text-based (no
// bundler / TS execution) to stay consistent with the zero-dependency contract
// tooling. Used to catch wrapper<->schema payload drift.

import fs from "node:fs";
import path from "node:path";

function listTsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTsFiles(full));
    else if (/\.(ts|mts|cts)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

// From an offset that sits at the first char of a call argument, classify it:
//  - `''` / `""` / `` `` ``  -> { kind: 'empty' }
//  - `JSON.stringify({ ... })` -> { kind: 'object', keys: [...] }
//  - anything else            -> { kind: 'dynamic' }
function classifyCallArg(text) {
  let i = 0;
  while (i < text.length && /\s/.test(text[i])) i += 1;
  const rest = text.slice(i);
  if (/^(''|""|``)\s*\)/.test(rest)) return { kind: "empty", keys: [] };
  const js = "JSON.stringify(";
  if (!rest.startsWith(js)) return { kind: "dynamic", keys: [] };
  // Find the object literal inside JSON.stringify(...).
  const afterJs = rest.slice(js.length);
  let j = 0;
  while (j < afterJs.length && /\s/.test(afterJs[j])) j += 1;
  if (afterJs[j] !== "{") return { kind: "dynamic", keys: [] };
  const body = extractBalanced(afterJs, j, "{", "}");
  if (body === null) return { kind: "dynamic", keys: [] };
  return { kind: "object", keys: topLevelKeys(body) };
}

// Return the content BETWEEN the matching open/close (exclusive), starting at
// index `start` which must point at `open`. Handles nested braces and strings.
function extractBalanced(text, start, open, close) {
  let depth = 0;
  let str = null;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (str) {
      if (ch === "\\") { i += 1; continue; }
      if (ch === str) str = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") { str = ch; continue; }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return text.slice(start + 1, i);
    }
  }
  return null;
}

// Split an object-literal body on top-level commas and pull the key from each part.
function topLevelKeys(body) {
  const keys = [];
  let depth = 0;
  let str = null;
  let seg = "";
  const flush = () => {
    const s = seg.trim();
    seg = "";
    if (!s) return;
    // key is the text before the first top-level ':' (or the whole shorthand).
    let key = s;
    let d = 0;
    let inStr = null;
    for (let k = 0; k < s.length; k += 1) {
      const c = s[k];
      if (inStr) { if (c === "\\") { k += 1; continue; } if (c === inStr) inStr = null; continue; }
      if (c === "'" || c === '"' || c === "`") { inStr = c; continue; }
      if ("{[(".includes(c)) d += 1;
      else if ("}])".includes(c)) d -= 1;
      else if (c === ":" && d === 0) { key = s.slice(0, k); break; }
    }
    key = key.trim().replace(/^['"`]|['"`]$/g, "");
    if (key.startsWith("...")) return; // spread — not a plain key
    if (/^[A-Za-z_$][\w$]*$/.test(key)) keys.push(key);
  };
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (str) { seg += ch; if (ch === "\\") { seg += body[++i] ?? ""; continue; } if (ch === str) str = null; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { str = ch; seg += ch; continue; }
    if ("{[(".includes(ch)) depth += 1;
    else if ("}])".includes(ch)) depth -= 1;
    if (ch === "," && depth === 0) { flush(); continue; }
    seg += ch;
  }
  flush();
  return keys;
}

/** Map every `cognia_*` wrapper call in `srcDir` to its serialized payload shape. */
export function extractWrapperPayloads(srcDir) {
  const result = {};
  const callRe = /callHost(?:Json)?(?:<[^>]*>)?\(\s*['"](cognia_[a-z0-9_]+)['"]\s*,/g;
  for (const file of listTsFiles(srcDir)) {
    const content = fs.readFileSync(file, "utf8");
    let m;
    while ((m = callRe.exec(content)) !== null) {
      const fnName = m[1];
      result[fnName] = classifyCallArg(content.slice(callRe.lastIndex));
    }
  }
  return result;
}
