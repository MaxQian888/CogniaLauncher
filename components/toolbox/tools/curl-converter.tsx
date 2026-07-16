'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ToolSection,
  ToolTextArea,
  ToolOptionGroup,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  Preferences                                                                */
/* -------------------------------------------------------------------------- */

type CurlTarget = 'fetch' | 'axios' | 'python' | 'powershell';

const DEFAULT_PREFERENCES = {
  target: 'fetch',
} as const;

/* -------------------------------------------------------------------------- */
/*  Shell-aware tokenizer                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Split a command line into tokens, honouring single quotes (literal),
 * double quotes (with backslash escapes), backslash escapes outside quotes,
 * and `\<newline>` line continuations. Variables are never expanded.
 */
function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let started = false;
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];

    if (ch === '\\') {
      const next = input[i + 1];
      if (next === '\n') {
        i += 2;
        continue;
      }
      if (next === '\r' && input[i + 2] === '\n') {
        i += 3;
        continue;
      }
      if (next !== undefined) {
        current += next;
        started = true;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (ch === "'") {
      started = true;
      i += 1;
      while (i < n && input[i] !== "'") {
        current += input[i];
        i += 1;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      started = true;
      i += 1;
      while (i < n && input[i] !== '"') {
        if (input[i] === '\\') {
          const next = input[i + 1];
          if (next === '"' || next === '\\' || next === '$' || next === '`') {
            current += next;
            i += 2;
            continue;
          }
          if (next === '\n') {
            i += 2;
            continue;
          }
          current += input[i];
          i += 1;
          continue;
        }
        current += input[i];
        i += 1;
      }
      i += 1;
      continue;
    }

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      if (started) {
        tokens.push(current);
        current = '';
        started = false;
      }
      i += 1;
      continue;
    }

    current += ch;
    started = true;
    i += 1;
  }

  if (started) tokens.push(current);
  return tokens;
}

/* -------------------------------------------------------------------------- */
/*  cURL parser                                                                */
/* -------------------------------------------------------------------------- */

interface ParsedCurl {
  method: string;
  url: string;
  headers: [string, string][];
  body: string | null;
  bodyJson: unknown;
}

/** Short flags that consume the following token as a value. */
const VALUE_SHORT_FLAGS = new Set(['X', 'H', 'd', 'u', 'F', 'A', 'e', 'b', 'o', 'T', 'x', 'E']);

function isUrlLike(value: string): boolean {
  return /^https?:\/\//i.test(value) || /^[a-z0-9.-]+\.[a-z]{2,}([/:?#]|$)/i.test(value);
}

function tryParseJson(value: string): unknown {
  const trimmed = value.trim();
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

function parseCurl(input: string): ParsedCurl | null {
  const raw = tokenize(input);
  if (raw.length === 0) return null;

  const first = raw[0].toLowerCase();
  const looksLikeCurl = first === 'curl' || first === 'curl.exe';
  const tokens = looksLikeCurl ? raw.slice(1) : raw.slice();

  let method = '';
  let url = '';
  const headers: [string, string][] = [];
  let body: string | null = null;

  const dataParts: string[] = [];

  const pushHeader = (value: string) => {
    const idx = value.indexOf(':');
    if (idx === -1) return;
    const key = value.slice(0, idx).trim();
    const val = value.slice(idx + 1).trim();
    if (key) headers.push([key, val]);
  };

  for (let i = 0; i < tokens.length; i += 1) {
    let token = tokens[i];
    let inlineValue: string | null = null;

    // Split attached short-flag values, e.g. -XPOST -> -X POST.
    if (token.length > 2 && token[0] === '-' && token[1] !== '-') {
      const flag = token[1];
      if (VALUE_SHORT_FLAGS.has(flag)) {
        inlineValue = token.slice(2);
        token = `-${flag}`;
      }
    }

    const takeValue = (): string => {
      if (inlineValue !== null) return inlineValue;
      i += 1;
      return tokens[i] ?? '';
    };

    switch (token) {
      case '-X':
      case '--request':
        method = takeValue().toUpperCase();
        break;
      case '-H':
      case '--header':
        pushHeader(takeValue());
        break;
      case '-d':
      case '--data':
      case '--data-raw':
      case '--data-ascii':
      case '--data-binary':
      case '--data-urlencode':
        dataParts.push(takeValue());
        break;
      case '--json': {
        const value = takeValue();
        dataParts.push(value);
        if (!headers.some(([k]) => k.toLowerCase() === 'content-type')) {
          headers.push(['Content-Type', 'application/json']);
        }
        break;
      }
      case '-u':
      case '--user': {
        const creds = takeValue();
        try {
          headers.push(['Authorization', `Basic ${btoa(creds)}`]);
        } catch {
          headers.push(['Authorization', `Basic ${creds}`]);
        }
        break;
      }
      case '-F':
      case '--form':
        // Multipart form data is not modelled; consume the value gracefully.
        takeValue();
        break;
      case '--url':
        url = takeValue();
        break;
      // Value-taking flags we don't model: consume the value so it is not
      // mistaken for the URL.
      case '-A':
      case '--user-agent':
      case '-e':
      case '--referer':
      case '-b':
      case '--cookie':
      case '-o':
      case '--output':
      case '-T':
      case '--upload-file':
      case '-x':
      case '--proxy':
      case '-E':
      case '--cert':
      case '--cacert':
      case '--connect-timeout':
      case '--max-time':
      case '--retry':
        takeValue();
        break;
      default:
        if (token.startsWith('-')) {
          // Unknown boolean flag (e.g. -sSL, --compressed); skip.
          break;
        }
        if (!url) url = token;
        break;
    }
  }

  if (dataParts.length > 0) {
    body = dataParts.join('&');
  }

  if (!method) {
    method = body !== null ? 'POST' : 'GET';
  }

  if (!url || !(isUrlLike(url) || looksLikeCurl)) return null;

  const bodyJson = body !== null ? tryParseJson(body) : undefined;

  return { method, url, headers, body, bodyJson };
}

/* -------------------------------------------------------------------------- */
/*  Serialization helpers                                                      */
/* -------------------------------------------------------------------------- */

/** Add `pad` before every line except the first (for embedding blocks). */
function indentBlock(text: string, pad: string): string {
  return text
    .split('\n')
    .map((line, index) => (index === 0 ? line : pad + line))
    .join('\n');
}

function toPython(value: unknown, indent: number): string {
  const pad = '    '.repeat(indent);
  const padIn = '    '.repeat(indent + 1);
  if (value === null) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const items = value.map((v) => `${padIn}${toPython(v, indent + 1)}`).join(',\n');
    return `[\n${items},\n${pad}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    const items = entries
      .map(([k, v]) => `${padIn}${JSON.stringify(k)}: ${toPython(v, indent + 1)}`)
      .join(',\n');
    return `{\n${items},\n${pad}}`;
  }
  return 'None';
}

const STANDARD_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

/* -------------------------------------------------------------------------- */
/*  Target generators                                                          */
/* -------------------------------------------------------------------------- */

function generateFetch(parsed: ParsedCurl): string {
  const { method, url, headers, body, bodyJson } = parsed;
  const lines: string[] = [`const response = await fetch(${JSON.stringify(url)}, {`];
  lines.push(`  method: ${JSON.stringify(method)},`);

  if (headers.length > 0) {
    lines.push('  headers: {');
    for (const [key, value] of headers) {
      lines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
    }
    lines.push('  },');
  }

  if (body !== null) {
    if (bodyJson !== undefined) {
      const block = indentBlock(JSON.stringify(bodyJson, null, 2), '  ');
      lines.push(`  body: JSON.stringify(${block}),`);
    } else {
      lines.push(`  body: ${JSON.stringify(body)},`);
    }
  }

  lines.push('});');
  lines.push('const data = await response.json();');
  return lines.join('\n');
}

function generateAxios(parsed: ParsedCurl): string {
  const { method, url, headers, body, bodyJson } = parsed;
  const lower = method.toLowerCase();
  const hasData = body !== null;
  const withData = STANDARD_METHODS.has(method) && ['POST', 'PUT', 'PATCH'].includes(method);

  const configLines: string[] = [];
  if (headers.length > 0) {
    configLines.push('  headers: {');
    for (const [key, value] of headers) {
      configLines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
    }
    configLines.push('  },');
  }
  const config = configLines.length > 0 ? `{\n${configLines.join('\n')}\n}` : '';

  const dataArg = () => {
    if (!hasData) return null;
    if (bodyJson !== undefined) return indentBlock(JSON.stringify(bodyJson, null, 2), '');
    return JSON.stringify(body);
  };

  const args: string[] = [JSON.stringify(url)];
  const fn = STANDARD_METHODS.has(method) ? `axios.${lower}` : 'axios.request';

  if (fn === 'axios.request') {
    const requestConfigLines = [`  method: ${JSON.stringify(method)},`, `  url: ${JSON.stringify(url)},`];
    if (headers.length > 0) {
      requestConfigLines.push('  headers: {');
      for (const [key, value] of headers) {
        requestConfigLines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
      }
      requestConfigLines.push('  },');
    }
    if (hasData) {
      const d = dataArg();
      requestConfigLines.push(`  data: ${d},`);
    }
    return `const response = await axios.request({\n${requestConfigLines.join('\n')}\n});`;
  }

  if (withData) {
    args.push(hasData ? (dataArg() as string) : '{}');
    if (config) args.push(config);
  } else if (config) {
    args.push(config);
  }

  return `const response = await ${fn}(${args.join(', ')});`;
}

function generatePython(parsed: ParsedCurl): string {
  const { method, url, headers, body, bodyJson } = parsed;
  const lower = method.toLowerCase();
  const useRequest = !STANDARD_METHODS.has(method);

  const lines: string[] = ['import requests', ''];
  const args: string[] = [];

  if (useRequest) {
    args.push(`    ${JSON.stringify(method)}`);
  }
  args.push(`    ${JSON.stringify(url)}`);

  if (headers.length > 0) {
    const headerObj: Record<string, string> = {};
    for (const [key, value] of headers) headerObj[key] = value;
    args.push(`    headers=${toPython(headerObj, 1)}`);
  }

  if (body !== null) {
    if (bodyJson !== undefined) {
      args.push(`    json=${toPython(bodyJson, 1)}`);
    } else {
      args.push(`    data=${JSON.stringify(body)}`);
    }
  }

  const fn = useRequest ? 'requests.request' : `requests.${lower}`;
  lines.push(`response = ${fn}(`);
  lines.push(args.join(',\n') + ',');
  lines.push(')');
  lines.push('data = response.json()');
  return lines.join('\n');
}

function generatePowershell(parsed: ParsedCurl): string {
  const { method, url, headers, body, bodyJson } = parsed;
  const lines: string[] = [];
  const contentType = headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1];

  if (headers.length > 0) {
    lines.push('$headers = @{');
    for (const [key, value] of headers) {
      if (key.toLowerCase() === 'content-type') continue;
      lines.push(`    ${JSON.stringify(key)} = ${JSON.stringify(value)}`);
    }
    lines.push('}');
    lines.push('');
  }

  if (body !== null) {
    const literal = bodyJson !== undefined ? JSON.stringify(bodyJson) : body;
    lines.push(`$body = ${JSON.stringify(literal)}`);
    lines.push('');
  }

  const parts = [`Invoke-RestMethod -Uri ${JSON.stringify(url)}`, `-Method ${method}`];
  if (headers.some(([k]) => k.toLowerCase() !== 'content-type')) parts.push('-Headers $headers');
  if (body !== null) parts.push('-Body $body');
  if (contentType) parts.push(`-ContentType ${JSON.stringify(contentType)}`);

  lines.push(parts.join(' '));
  return lines.join('\n');
}

function generate(parsed: ParsedCurl, target: CurlTarget): string {
  switch (target) {
    case 'axios':
      return generateAxios(parsed);
    case 'python':
      return generatePython(parsed);
    case 'powershell':
      return generatePowershell(parsed);
    case 'fetch':
    default:
      return generateFetch(parsed);
  }
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                   */
/* -------------------------------------------------------------------------- */

export default function CurlConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('curl-converter', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');
  const target = preferences.target as CurlTarget;

  const { output, error } = useMemo(() => {
    if (!input.trim()) return { output: '', error: null as string | null };

    if (input.length > TOOLBOX_LIMITS.converterChars) {
      return {
        output: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }

    const parsed = parseCurl(input);
    if (!parsed) {
      return { output: '', error: t('toolbox.tools.curlConverter.invalidCommand') };
    }

    return { output: generate(parsed, target), error: null };
  }, [input, target, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.curlConverter.input')}>
          <ToolTextArea
            label={t('toolbox.tools.curlConverter.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.curlConverter.inputPlaceholder')}
            showPaste
            showClear
            rows={6}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />

          <ToolOptionGroup className="mt-3">
            <Select value={preferences.target} onValueChange={(value) => setPreferences({ target: value })}>
              <SelectTrigger className="w-56 h-8" aria-label={t('toolbox.tools.curlConverter.target')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fetch">{t('toolbox.tools.curlConverter.targetFetch')}</SelectItem>
                <SelectItem value="axios">{t('toolbox.tools.curlConverter.targetAxios')}</SelectItem>
                <SelectItem value="python">{t('toolbox.tools.curlConverter.targetPython')}</SelectItem>
                <SelectItem value="powershell">{t('toolbox.tools.curlConverter.targetPowershell')}</SelectItem>
              </SelectContent>
            </Select>
          </ToolOptionGroup>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        <ToolSection title={t('toolbox.tools.curlConverter.output')}>
          <ToolTextArea
            label={t('toolbox.tools.curlConverter.output')}
            value={output}
            readOnly
            rows={12}
          />
        </ToolSection>
      </div>
    </div>
  );
}
