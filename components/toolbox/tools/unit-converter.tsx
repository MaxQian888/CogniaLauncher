'use client';

import { useCallback, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ToolSection,
  ToolOutputBlock,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

type UnitCategory = 'length' | 'mass' | 'dataSize' | 'temperature' | 'time';

interface UnitDef {
  key: string;
  toBase: number;
}

const LINEAR_UNITS: Record<Exclude<UnitCategory, 'temperature'>, UnitDef[]> = {
  length: [
    { key: 'm', toBase: 1 },
    { key: 'km', toBase: 1000 },
    { key: 'cm', toBase: 0.01 },
    { key: 'mm', toBase: 0.001 },
    { key: 'mi', toBase: 1609.344 },
    { key: 'yd', toBase: 0.9144 },
    { key: 'ft', toBase: 0.3048 },
    { key: 'in', toBase: 0.0254 },
  ],
  mass: [
    { key: 'g', toBase: 1 },
    { key: 'kg', toBase: 1000 },
    { key: 'mg', toBase: 0.001 },
    { key: 't', toBase: 1_000_000 },
    { key: 'lb', toBase: 453.59237 },
    { key: 'oz', toBase: 28.349523125 },
  ],
  dataSize: [
    { key: 'B', toBase: 1 },
    { key: 'KB', toBase: 1_000 },
    { key: 'MB', toBase: 1_000_000 },
    { key: 'GB', toBase: 1_000_000_000 },
    { key: 'TB', toBase: 1_000_000_000_000 },
    { key: 'KiB', toBase: 1024 },
    { key: 'MiB', toBase: 1024 ** 2 },
    { key: 'GiB', toBase: 1024 ** 3 },
  ],
  time: [
    { key: 'ms', toBase: 1 },
    { key: 's', toBase: 1000 },
    { key: 'min', toBase: 60_000 },
    { key: 'h', toBase: 3_600_000 },
    { key: 'day', toBase: 86_400_000 },
  ],
};

const TEMPERATURE_UNITS: UnitDef[] = [
  { key: 'C', toBase: 0 },
  { key: 'F', toBase: 0 },
  { key: 'K', toBase: 0 },
];

const CATEGORIES: UnitCategory[] = ['length', 'mass', 'dataSize', 'temperature', 'time'];

const DEFAULT_PREFERENCES = { category: 'length' } as const;

function isUnitCategory(value: string): value is UnitCategory {
  return (CATEGORIES as string[]).includes(value);
}

function getUnitsForCategory(category: UnitCategory): UnitDef[] {
  return category === 'temperature' ? TEMPERATURE_UNITS : LINEAR_UNITS[category];
}

function celsiusFrom(value: number, unit: string): number {
  switch (unit) {
    case 'F':
      return ((value - 32) * 5) / 9;
    case 'K':
      return value - 273.15;
    default:
      return value;
  }
}

function celsiusTo(celsius: number, unit: string): number {
  switch (unit) {
    case 'F':
      return (celsius * 9) / 5 + 32;
    case 'K':
      return celsius + 273.15;
    default:
      return celsius;
  }
}

function convert(category: UnitCategory, from: string, to: string, value: number): number {
  if (category === 'temperature') {
    return celsiusTo(celsiusFrom(value, from), to);
  }
  const units = LINEAR_UNITS[category];
  const fromDef = units.find((unit) => unit.key === from);
  const toDef = units.find((unit) => unit.key === to);
  if (!fromDef || !toDef) return NaN;
  return (value * fromDef.toBase) / toDef.toBase;
}

function formatValue(value: number): string {
  if (!Number.isFinite(value)) return value.toString();
  if (Number.isInteger(value)) return value.toString();
  return Number(value.toPrecision(10)).toString();
}

export default function UnitConverter({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('unit-converter', DEFAULT_PREFERENCES);
  const category: UnitCategory = isUnitCategory(preferences.category) ? preferences.category : 'length';
  const units = useMemo(() => getUnitsForCategory(category), [category]);

  const [fromUnit, setFromUnit] = useState(() => getUnitsForCategory(category)[0].key);
  const [toUnit, setToUnit] = useState(() => {
    const initialUnits = getUnitsForCategory(category);
    return initialUnits[1]?.key ?? initialUnits[0].key;
  });
  const [rawValue, setRawValue] = useState('');

  const handleCategoryChange = useCallback(
    (nextCategory: string) => {
      if (!isUnitCategory(nextCategory)) return;
      setPreferences({ category: nextCategory });
      const nextUnits = getUnitsForCategory(nextCategory);
      setFromUnit(nextUnits[0].key);
      setToUnit(nextUnits[1]?.key ?? nextUnits[0].key);
    },
    [setPreferences],
  );

  const { result, error } = useMemo(() => {
    const trimmed = rawValue.trim();
    if (!trimmed) return { result: null, error: null };
    if (trimmed.length > TOOLBOX_LIMITS.converterChars) {
      return {
        result: null,
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      };
    }
    const numeric = Number(trimmed);
    if (Number.isNaN(numeric)) {
      return { result: null, error: t('toolbox.tools.unitConverter.invalidNumber') };
    }
    const converted = convert(category, fromUnit, toUnit, numeric);
    if (!Number.isFinite(converted)) {
      return { result: null, error: t('toolbox.tools.unitConverter.invalidNumber') };
    }
    return { result: formatValue(converted), error: null };
  }, [rawValue, category, fromUnit, toUnit, t]);

  const getOutput = useCallback(() => result ?? '', [result]);
  useToolIO({ onInject: setRawValue, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection
          title={t('toolbox.tools.unitConverter.name')}
          description={t('toolbox.tools.unitConverter.desc')}
        >
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                {t('toolbox.tools.unitConverter.category')}
              </Label>
              <Select value={category} onValueChange={handleCategoryChange}>
                <SelectTrigger className="w-full sm:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {t(`toolbox.tools.unitConverter.category_${cat}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="unit-converter-from" className="text-xs text-muted-foreground">
                  {t('toolbox.tools.unitConverter.from')}
                </Label>
                <Select value={fromUnit} onValueChange={setFromUnit}>
                  <SelectTrigger id="unit-converter-from" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {units.map((unit) => (
                      <SelectItem key={unit.key} value={unit.key}>
                        {t(`toolbox.tools.unitConverter.unit_${unit.key}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit-converter-to" className="text-xs text-muted-foreground">
                  {t('toolbox.tools.unitConverter.to')}
                </Label>
                <Select value={toUnit} onValueChange={setToUnit}>
                  <SelectTrigger id="unit-converter-to" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {units.map((unit) => (
                      <SelectItem key={unit.key} value={unit.key}>
                        {t(`toolbox.tools.unitConverter.unit_${unit.key}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="unit-converter-value" className="text-xs text-muted-foreground">
                {t('toolbox.tools.unitConverter.value')}
              </Label>
              <Input
                id="unit-converter-value"
                value={rawValue}
                onChange={(e) => setRawValue(e.target.value)}
                placeholder={t('toolbox.tools.unitConverter.placeholder')}
                inputMode="decimal"
                className="font-mono"
                maxLength={TOOLBOX_LIMITS.converterChars}
              />
            </div>
          </div>
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {result !== null && (
          <ToolSection title={t('toolbox.tools.unitConverter.result')}>
            <ToolOutputBlock value={result} />
          </ToolSection>
        )}
      </div>
    </div>
  );
}
