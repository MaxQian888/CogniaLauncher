'use client';

import { useCallback, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

/* ---------------------------------------------------------------------------
 * Preferences
 * --------------------------------------------------------------------------- */

const DEFAULT_PREFERENCES = {
  rootName: 'RootObject',
  declarationKind: 'interface',
} as const;

/* ---------------------------------------------------------------------------
 * Type inference model
 * --------------------------------------------------------------------------- */

interface ObjectMember {
  key: string;
  type: string;
  optional: boolean;
}

type Declaration =
  | { kind: 'object'; name: string; members: ObjectMember[] }
  | { kind: 'alias'; name: string; type: string };

interface InferContext {
  declarations: Declaration[];
  usedNames: Set<string>;
}

function sanitizeTypeName(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_$]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  const named = cleaned || 'Field';
  return /^[0-9]/.test(named) ? `Type${named}` : named;
}

function singularize(name: string): string {
  if (/[^aeiou]ies$/i.test(name)) return name.replace(/ies$/i, 'y');
  if (/(s|x|z|ch|sh)es$/i.test(name)) return name.replace(/es$/i, '');
  if (/[^s]s$/i.test(name) && !/ss$/i.test(name)) return name.replace(/s$/i, '');
  return `${name}Item`;
}

function uniqueName(base: string, ctx: InferContext): string {
  let name = base || 'Type';
  let i = 1;
  while (ctx.usedNames.has(name)) {
    name = `${base}${i}`;
    i += 1;
  }
  ctx.usedNames.add(name);
  return name;
}

function primitiveTypeOf(value: unknown): string {
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return 'unknown';
}

function inferArrayType(arr: unknown[], nameHint: string, ctx: InferContext): string {
  if (arr.length === 0) return 'unknown[]';

  const hasNull = arr.some((v) => v === null);
  const nonNull = arr.filter((v) => v !== null);
  const objectItems = nonNull.filter(
    (v) => typeof v === 'object' && !Array.isArray(v),
  ) as Record<string, unknown>[];
  const otherItems = nonNull.filter((v) => !(typeof v === 'object' && !Array.isArray(v)));

  const elementTypes = new Set<string>();

  if (objectItems.length > 0) {
    const name = inferMergedObjectType(objectItems, singularize(nameHint), ctx);
    elementTypes.add(name);
  }
  for (const item of otherItems) {
    if (Array.isArray(item)) {
      elementTypes.add(inferArrayType(item, nameHint, ctx));
    } else {
      elementTypes.add(primitiveTypeOf(item));
    }
  }
  if (hasNull) elementTypes.add('null');

  const options = Array.from(elementTypes);
  const elementTypeStr = options.length === 1 ? options[0] : `(${options.join(' | ')})`;
  return `${elementTypeStr}[]`;
}

function inferMergedObjectType(
  items: Record<string, unknown>[],
  nameHint: string,
  ctx: InferContext,
): string {
  const name = uniqueName(sanitizeTypeName(nameHint), ctx);
  const decl: Declaration = { kind: 'object', name, members: [] };
  ctx.declarations.push(decl);
  if (decl.kind !== 'object') return name;

  const allKeys = new Set<string>();
  for (const item of items) {
    for (const key of Object.keys(item)) allKeys.add(key);
  }

  for (const key of allKeys) {
    const presentIn = items.filter((item) => key in item);
    const missingInSome = presentIn.length < items.length;
    const values = presentIn.map((item) => item[key]);
    const hasNullValue = values.some((v) => v === null);
    const nonNullValues = values.filter((v) => v !== null);

    const typeSet = new Set<string>();
    for (const value of nonNullValues) {
      if (Array.isArray(value)) {
        typeSet.add(inferArrayType(value, key, ctx));
      } else if (typeof value === 'object') {
        typeSet.add(inferMergedObjectType([value as Record<string, unknown>], key, ctx));
      } else {
        typeSet.add(primitiveTypeOf(value));
      }
    }
    if (typeSet.size === 0) typeSet.add('unknown');

    const typeOptions = Array.from(typeSet);
    const typeStr = typeOptions.length === 1 ? typeOptions[0] : `(${typeOptions.join(' | ')})`;
    decl.members.push({ key, type: typeStr, optional: missingInSome || hasNullValue });
  }

  return name;
}

function isValidIdentifier(key: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
}

function renderDeclaration(decl: Declaration, useInterfaceKeyword: boolean): string {
  if (decl.kind === 'alias') {
    return `type ${decl.name} = ${decl.type};`;
  }
  if (decl.members.length === 0) {
    return useInterfaceKeyword ? `interface ${decl.name} {}` : `type ${decl.name} = {};`;
  }
  const body = decl.members
    .map((m) => {
      const key = isValidIdentifier(m.key) ? m.key : JSON.stringify(m.key);
      return `  ${key}${m.optional ? '?' : ''}: ${m.type};`;
    })
    .join('\n');
  return useInterfaceKeyword
    ? `interface ${decl.name} {\n${body}\n}`
    : `type ${decl.name} = {\n${body}\n};`;
}

function jsonToTypeScript(
  jsonText: string,
  rootName: string,
  useInterfaceKeyword: boolean,
): { code: string } | { error: 'parse' } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { error: 'parse' };
  }

  const ctx: InferContext = { declarations: [], usedNames: new Set() };
  const sanitizedRoot = sanitizeTypeName(rootName) || 'RootObject';

  if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
    inferMergedObjectType([parsed as Record<string, unknown>], sanitizedRoot, ctx);
  } else if (Array.isArray(parsed)) {
    ctx.usedNames.add(sanitizedRoot);
    const elementType = inferArrayType(parsed, sanitizedRoot, ctx);
    ctx.declarations.unshift({ kind: 'alias', name: sanitizedRoot, type: elementType });
  } else {
    ctx.declarations.push({ kind: 'alias', name: sanitizedRoot, type: primitiveTypeOf(parsed) });
  }

  const code = ctx.declarations
    .map((decl) => renderDeclaration(decl, useInterfaceKeyword))
    .join('\n\n');
  return { code };
}

/* ---------------------------------------------------------------------------
 * Component
 * --------------------------------------------------------------------------- */

export default function JsonToTypescript({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('json-to-typescript', DEFAULT_PREFERENCES);
  const [input, setInput] = useState('');

  const { code, error } = useMemo(() => {
    if (!input.trim()) return { code: '', error: null as string | null };
    if (input.length > TOOLBOX_LIMITS.converterChars) {
      return {
        code: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }
    const result = jsonToTypeScript(input, preferences.rootName, preferences.declarationKind === 'interface');
    if ('error' in result) {
      return { code: '', error: t('toolbox.tools.jsonToTypescript.invalidJson') };
    }
    return { code: result.code, error: null };
  }, [input, preferences.rootName, preferences.declarationKind, t]);

  const getOutput = useCallback(() => code, [code]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.jsonToTypescript.input')}>
          <ToolTextArea
            label={t('toolbox.tools.jsonToTypescript.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.jsonToTypescript.placeholder')}
            showPaste
            showClear
            rows={8}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        <ToolOptionGroup>
          <div className="flex items-center gap-2">
            <Label htmlFor="json-to-ts-root-name" className="text-xs whitespace-nowrap">
              {t('toolbox.tools.jsonToTypescript.rootName')}
            </Label>
            <Input
              id="json-to-ts-root-name"
              value={preferences.rootName}
              onChange={(e) => setPreferences({ rootName: e.target.value })}
              className="h-8 w-40 font-mono text-sm"
              maxLength={64}
            />
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="json-to-ts-kind" className="text-xs whitespace-nowrap">
              {t('toolbox.tools.jsonToTypescript.declarationKind')}
            </Label>
            <Select
              value={preferences.declarationKind}
              onValueChange={(value) => setPreferences({ declarationKind: value })}
            >
              <SelectTrigger id="json-to-ts-kind" className="w-32 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="interface">{t('toolbox.tools.jsonToTypescript.interfaceOption')}</SelectItem>
                <SelectItem value="type">{t('toolbox.tools.jsonToTypescript.typeOption')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </ToolOptionGroup>

        {error && <ToolValidationMessage message={error} />}

        {code && (
          <ToolSection title={t('toolbox.tools.jsonToTypescript.output')}>
            <ToolTextArea
              label={t('toolbox.tools.jsonToTypescript.output')}
              value={code}
              readOnly
              rows={14}
            />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
