'use client';

import { useCallback, useMemo, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  ToolSection,
  ToolOutputBlock,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import type { ToolComponentProps } from '@/types/toolbox';

type Who = 'owner' | 'group' | 'other';
type Perm = 'r' | 'w' | 'x';

type PermState = Record<Who, Record<Perm, boolean>>;
type SpecialState = { setuid: boolean; setgid: boolean; sticky: boolean };

const WHO: Who[] = ['owner', 'group', 'other'];
const PERMS: Perm[] = ['r', 'w', 'x'];

const DEFAULT_PERMS: PermState = {
  owner: { r: true, w: true, x: true },
  group: { r: true, w: false, x: true },
  other: { r: true, w: false, x: true },
};
const DEFAULT_SPECIAL: SpecialState = { setuid: false, setgid: false, sticky: false };

function digitFor(perm: Record<Perm, boolean>): number {
  return (perm.r ? 4 : 0) + (perm.w ? 2 : 0) + (perm.x ? 1 : 0);
}

function toOctal(perms: PermState, special: SpecialState): string {
  const specialDigit =
    (special.setuid ? 4 : 0) + (special.setgid ? 2 : 0) + (special.sticky ? 1 : 0);
  const body = WHO.map((who) => digitFor(perms[who])).join('');
  return `${specialDigit}${body}`;
}

function symbolFor(perm: Record<Perm, boolean>, special: boolean, stickyChar: 's' | 't'): string {
  const x = perm.x;
  let last = x ? 'x' : '-';
  if (special) last = x ? stickyChar : stickyChar.toUpperCase();
  return `${perm.r ? 'r' : '-'}${perm.w ? 'w' : '-'}${last}`;
}

function toSymbolic(perms: PermState, special: SpecialState): string {
  return (
    symbolFor(perms.owner, special.setuid, 's') +
    symbolFor(perms.group, special.setgid, 's') +
    symbolFor(perms.other, special.sticky, 't')
  );
}

function parseOctal(value: string): { perms: PermState; special: SpecialState } | null {
  if (!/^[0-7]{3,4}$/.test(value)) return null;
  const digits = value.padStart(4, '0').split('').map(Number);
  const [special, ...body] = digits;
  const fromDigit = (d: number): Record<Perm, boolean> => ({
    r: (d & 4) !== 0,
    w: (d & 2) !== 0,
    x: (d & 1) !== 0,
  });
  return {
    perms: { owner: fromDigit(body[0]), group: fromDigit(body[1]), other: fromDigit(body[2]) },
    special: {
      setuid: (special & 4) !== 0,
      setgid: (special & 2) !== 0,
      sticky: (special & 1) !== 0,
    },
  };
}

export default function ChmodCalculator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [perms, setPerms] = useState<PermState>(DEFAULT_PERMS);
  const [special, setSpecial] = useState<SpecialState>(DEFAULT_SPECIAL);
  const [octalInput, setOctalInput] = useState('');
  const [octalError, setOctalError] = useState<string | null>(null);

  const octal = useMemo(() => toOctal(perms, special), [perms, special]);
  const symbolic = useMemo(() => toSymbolic(perms, special), [perms, special]);

  const getOutput = useCallback(() => octal, [octal]);
  useToolIO({ getOutput });

  const togglePerm = (who: Who, perm: Perm) =>
    setPerms((prev) => ({ ...prev, [who]: { ...prev[who], [perm]: !prev[who][perm] } }));

  const applyOctal = (raw: string) => {
    setOctalInput(raw);
    if (!raw.trim()) {
      setOctalError(null);
      return;
    }
    const parsed = parseOctal(raw.trim());
    if (!parsed) {
      setOctalError('invalidOctal');
      return;
    }
    setOctalError(null);
    setPerms(parsed.perms);
    setSpecial(parsed.special);
  };

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.chmodCalculator.permissions')}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="py-1 text-left font-medium" />
                  {PERMS.map((perm) => (
                    <th key={perm} className="px-2 py-1 text-center font-medium">
                      {t(`toolbox.tools.chmodCalculator.perm_${perm}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {WHO.map((who) => (
                  <tr key={who} className="border-t">
                    <td className="py-1.5 font-medium">{t(`toolbox.tools.chmodCalculator.who_${who}`)}</td>
                    {PERMS.map((perm) => (
                      <td key={perm} className="px-2 py-1.5 text-center">
                        <Checkbox
                          checked={perms[who][perm]}
                          onCheckedChange={() => togglePerm(who, perm)}
                          aria-label={`${who} ${perm}`}
                          data-testid={`chmod-${who}-${perm}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            {(['setuid', 'setgid', 'sticky'] as const).map((bit) => (
              <div key={bit} className="flex items-center gap-1.5">
                <Checkbox
                  id={`chmod-special-${bit}`}
                  checked={special[bit]}
                  onCheckedChange={(checked) =>
                    setSpecial((prev) => ({ ...prev, [bit]: checked === true }))
                  }
                  data-testid={`chmod-special-${bit}`}
                />
                <Label htmlFor={`chmod-special-${bit}`} className="text-xs">
                  {t(`toolbox.tools.chmodCalculator.${bit}`)}
                </Label>
              </div>
            ))}
          </div>
        </ToolSection>

        <ToolSection
          title={t('toolbox.tools.chmodCalculator.results')}
          headerRight={<Badge variant="secondary" className="font-mono">{symbolic}</Badge>}
        >
          <ToolOutputBlock value={`chmod ${octal} <file>\n${octal}  ${symbolic}`} />
          <div className="mt-3">
            <ToolTextArea
              label={t('toolbox.tools.chmodCalculator.fromOctal')}
              value={octalInput}
              onChange={applyOctal}
              placeholder="755"
              rows={1}
              showCopy={false}
              maxLength={4}
            />
            {octalError && (
              <ToolValidationMessage
                className="mt-2"
                message={t('toolbox.tools.chmodCalculator.invalidOctal')}
              />
            )}
          </div>
        </ToolSection>
      </div>
    </div>
  );
}
