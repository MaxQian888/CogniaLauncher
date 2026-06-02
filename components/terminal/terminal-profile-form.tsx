'use client';

import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Plus, Trash2 } from 'lucide-react';
import { DestinationPicker } from '@/components/downloads/destination-picker';
import type { ShellInfo, TerminalProfile, TerminalHostInfo, LaunchMode } from '@/types/tauri';
import { useLocale } from '@/components/providers/locale-provider';
import { cn } from '@/lib/utils';

export interface TerminalProfileFormValue {
  name: string;
  shellId: string;
  argsRaw: string;
  cwd: string;
  startupCommand: string;
  envType: string;
  envVersion: string;
  color: string;
  envVars: [string, string][];
  /** Terminal host id to launch into; '' = use default host. */
  hostId: string;
  /** Keep the window open after the startup command finishes. */
  keepOpen: boolean;
  /** External (interactive window) vs captured (run-once). */
  launchMode: LaunchMode;
  /** Optional organization group. */
  group: string;
  /** Comma-separated tags. */
  tagsRaw: string;
  /** Pinned-to-top favorite flag. */
  favorite: boolean;
}

/** Parse the comma-separated tags field into a clean string array. */
export function parseTags(tagsRaw: string): string[] {
  return tagsRaw
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

const PROFILE_COLORS: { value: string; label: string }[] = [
  { value: '', label: 'None' },
  { value: '#6366f1', label: 'Indigo' },
  { value: '#3b82f6', label: 'Blue' },
  { value: '#22c55e', label: 'Green' },
  { value: '#f97316', label: 'Orange' },
  { value: '#a855f7', label: 'Purple' },
  { value: '#ef4444', label: 'Red' },
];

export function createEmptyProfileFormValue(): TerminalProfileFormValue {
  return {
    name: '',
    shellId: '',
    argsRaw: '',
    cwd: '',
    startupCommand: '',
    envType: '',
    envVersion: '',
    color: '',
    envVars: [],
    hostId: '',
    keepOpen: true,
    launchMode: 'external',
    group: '',
    tagsRaw: '',
    favorite: false,
  };
}

export function profileToFormValue(
  source: TerminalProfile | null | undefined,
  fallbackShellId = '',
): TerminalProfileFormValue {
  if (!source) {
    return { ...createEmptyProfileFormValue(), shellId: fallbackShellId };
  }
  return {
    name: source.name ?? '',
    shellId: source.shellId ?? fallbackShellId,
    argsRaw: Array.isArray(source.args) ? source.args.join(' ') : '',
    cwd: source.cwd ?? '',
    startupCommand: source.startupCommand ?? '',
    envType: source.envType ?? '',
    envVersion: source.envVersion ?? '',
    color: source.color ?? '',
    envVars: Object.entries(source.envVars ?? {}) as [string, string][],
    hostId: source.launch?.host ?? '',
    keepOpen: source.launch?.keepOpen ?? true,
    launchMode: source.launch?.mode ?? 'external',
    group: source.group ?? '',
    tagsRaw: (source.tags ?? []).join(', '),
    favorite: source.favorite ?? false,
  };
}

export function formValueToProfile(
  value: TerminalProfileFormValue,
  base?: TerminalProfile | null,
): TerminalProfile {
  const envVarsObj: Record<string, string> = {};
  for (const [key, val] of value.envVars) {
    if (key.trim()) {
      envVarsObj[key.trim()] = val;
    }
  }
  return {
    id: base?.id ?? '',
    name: value.name.trim() || 'Untitled',
    shellId: value.shellId,
    args: value.argsRaw.trim() ? value.argsRaw.trim().split(/\s+/) : [],
    envVars: envVarsObj,
    cwd: value.cwd.trim() || null,
    startupCommand: value.startupCommand.trim() || null,
    envType: value.envType.trim() || null,
    envVersion: value.envVersion.trim() || null,
    color: value.color || null,
    isDefault: base?.isDefault ?? false,
    createdAt: base?.createdAt ?? '',
    updatedAt: base?.updatedAt ?? '',
    launch: {
      host: value.hostId.trim() || null,
      keepOpen: value.keepOpen,
      mode: value.launchMode,
    },
    group: value.group.trim() || null,
    tags: parseTags(value.tagsRaw),
    favorite: value.favorite,
    // Preserve appearance/source/sortOrder/externalRef from the base profile.
    appearance: base?.appearance,
    sortOrder: base?.sortOrder ?? null,
    source: base?.source,
    externalRef: base?.externalRef ?? null,
  };
}

export function isProfileFormValid(value: TerminalProfileFormValue, shells: ShellInfo[]): boolean {
  if (!value.name.trim()) return false;
  if (!value.shellId) return false;
  if (shells.length === 0) return false;
  return true;
}

const WSL_DISTRO_FLAGS = new Set(['-d', '--distribution']);

/**
 * Parse `-d <distroName>` (or `--distribution <distroName>`) out of a raw args string.
 * Returns the extracted distro and the args with that pair removed.
 */
export function extractWslDistroFromArgs(argsRaw: string): {
  distro: string | null;
  cleanedArgs: string;
} {
  const tokens = argsRaw.trim() === '' ? [] : argsRaw.trim().split(/\s+/);
  const flagIndex = tokens.findIndex((token) => WSL_DISTRO_FLAGS.has(token));
  if (flagIndex === -1 || flagIndex === tokens.length - 1) {
    return { distro: null, cleanedArgs: argsRaw };
  }
  const distro = tokens[flagIndex + 1];
  const cleaned = [...tokens.slice(0, flagIndex), ...tokens.slice(flagIndex + 2)].join(' ');
  return { distro, cleanedArgs: cleaned };
}

/**
 * Inject `-d <distro>` at the front of an args string (after stripping any prior occurrence).
 * When distro is null/empty, returns args unchanged.
 */
export function injectWslDistroIntoArgs(argsRaw: string, distro: string | null): string {
  const { cleanedArgs } = extractWslDistroFromArgs(argsRaw);
  if (!distro) return cleanedArgs;
  const trimmed = cleanedArgs.trim();
  return trimmed === '' ? `-d ${distro}` : `-d ${distro} ${trimmed}`;
}

/**
 * Heuristic — the backend's ShellType enum does not include "wsl"; WSL profiles are
 * recognized by their executable path (`wsl.exe`) or by shell id/name containing `wsl`.
 */
export function isWslShell(shell: ShellInfo | null | undefined): boolean {
  if (!shell) return false;
  const path = shell.executablePath?.toLowerCase() ?? '';
  const name = shell.name?.toLowerCase() ?? '';
  const id = shell.id?.toLowerCase() ?? '';
  return (
    path.endsWith('\\wsl.exe') ||
    path.endsWith('/wsl') ||
    path.endsWith('/wsl.exe') ||
    name.includes('wsl') ||
    id.includes('wsl')
  );
}

interface TerminalProfileFormProps {
  value: TerminalProfileFormValue;
  onChange: (next: TerminalProfileFormValue) => void;
  shells: ShellInfo[];
  touched?: boolean;
  /** Optional slot rendered above the env vars section (e.g. import-from-shell button). */
  envVarsHeaderSlot?: React.ReactNode;
  /** Optional slot rendered after the shell selector (e.g. extra selectors). */
  postShellSlot?: React.ReactNode;
  /** Disable all fields (e.g. while saving). */
  disabled?: boolean;
  /** Whether to render the form within a constrained max width — defaults to full width. */
  className?: string;
  /**
   * Available WSL distributions. When the selected shell has shellType `wsl`, the form renders
   * a distro selector that synchronizes with the `-d <distro>` flag in argsRaw.
   */
  wslDistros?: { name: string; isDefault?: boolean }[];
  /** Whether WSL distros are still loading (controls placeholder text). */
  wslDistrosLoading?: boolean;
  /** Detected terminal hosts for the per-profile host selector. */
  hosts?: TerminalHostInfo[];
}

export function TerminalProfileForm({
  value,
  onChange,
  shells,
  touched = false,
  envVarsHeaderSlot,
  postShellSlot,
  disabled = false,
  className,
  wslDistros,
  wslDistrosLoading = false,
  hosts = [],
}: TerminalProfileFormProps) {
  const { t } = useLocale();
  const selectedShell = useMemo(
    () => shells.find((s) => s.id === value.shellId),
    [shells, value.shellId],
  );
  const isWsl = isWslShell(selectedShell);
  const currentWslDistro = useMemo(
    () => (isWsl ? extractWslDistroFromArgs(value.argsRaw).distro : null),
    [isWsl, value.argsRaw],
  );

  const update = <K extends keyof TerminalProfileFormValue>(
    key: K,
    next: TerminalProfileFormValue[K],
  ) => {
    onChange({ ...value, [key]: next });
  };

  const updateEnvVar = (index: number, field: 0 | 1, fieldValue: string) => {
    const nextEntries = value.envVars.map((entry, i) => {
      if (i !== index) return entry;
      const cloned: [string, string] = [entry[0], entry[1]];
      cloned[field] = fieldValue;
      return cloned;
    });
    update('envVars', nextEntries);
  };

  const handleAddEnvVar = () => {
    update('envVars', [...value.envVars, ['', '']]);
  };

  const handleRemoveEnvVar = (index: number) => {
    update('envVars', value.envVars.filter((_, i) => i !== index));
  };

  return (
    <div className={cn('grid gap-4 py-4', className)}>
      <div className="grid gap-2">
        <Label htmlFor="terminal-profile-name">{t('terminal.profileName')}</Label>
        <Input
          id="terminal-profile-name"
          className={cn(touched && !value.name.trim() && 'border-destructive')}
          value={value.name}
          onChange={(e) => update('name', e.target.value)}
          placeholder="My Terminal"
          disabled={disabled}
        />
        {touched && !value.name.trim() && (
          <p className="text-xs text-destructive">{t('terminal.requiredField')}</p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="terminal-profile-shell">{t('terminal.shell')}</Label>
        <Select
          value={value.shellId}
          onValueChange={(next) => update('shellId', next)}
          disabled={disabled || shells.length === 0}
        >
          <SelectTrigger
            id="terminal-profile-shell"
            className={cn(touched && !value.shellId && 'border-destructive')}
          >
            <SelectValue placeholder={t('terminal.selectShell')} />
          </SelectTrigger>
          <SelectContent>
            {shells.map((shell) => (
              <SelectItem key={shell.id} value={shell.id}>
                {shell.name} {shell.version ? `(v${shell.version})` : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {touched && !value.shellId && (
          <p className="text-xs text-destructive">{t('terminal.requiredField')}</p>
        )}
        {selectedShell && (
          <p className="text-xs text-muted-foreground font-mono truncate">
            {selectedShell.executablePath}
          </p>
        )}
      </div>

      {isWsl && (
        <div className="grid gap-2">
          <Label htmlFor="terminal-profile-wsl-distro">{t('terminal.wslDistro')}</Label>
          <Select
            value={currentWslDistro ?? ''}
            onValueChange={(next) => {
              const nextArgs = injectWslDistroIntoArgs(value.argsRaw, next || null);
              onChange({ ...value, argsRaw: nextArgs });
            }}
            disabled={disabled || wslDistrosLoading || !wslDistros || wslDistros.length === 0}
          >
            <SelectTrigger id="terminal-profile-wsl-distro">
              <SelectValue
                placeholder={
                  wslDistrosLoading
                    ? t('common.loading')
                    : !wslDistros || wslDistros.length === 0
                      ? t('terminal.wslNoDistros')
                      : t('terminal.wslDistroPlaceholder')
                }
              />
            </SelectTrigger>
            <SelectContent>
              {wslDistros?.map((distro) => (
                <SelectItem key={distro.name} value={distro.name}>
                  {distro.name}
                  {distro.isDefault ? ` (${t('terminal.default')})` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {currentWslDistro
              ? `args: -d ${currentWslDistro} …`
              : t('terminal.wslDistroPlaceholder')}
          </p>
        </div>
      )}

      {postShellSlot}

      <div className="grid gap-2">
        <Label htmlFor="terminal-profile-args">{t('terminal.shellArgs')}</Label>
        <Input
          id="terminal-profile-args"
          value={value.argsRaw}
          onChange={(e) => update('argsRaw', e.target.value)}
          placeholder="-NoLogo -l"
          disabled={disabled}
        />
      </div>

      <DestinationPicker
        value={value.cwd}
        onChange={(next) => update('cwd', next)}
        placeholder="~/projects"
        label={t('terminal.workingDirectory')}
        isDesktop={true}
        browseTooltip={t('terminal.workingDirectory')}
        mode="directory"
      />

      <div className="grid gap-2">
        <Label htmlFor="terminal-profile-startup">{t('terminal.startupCommand')}</Label>
        <Input
          id="terminal-profile-startup"
          value={value.startupCommand}
          onChange={(e) => update('startupCommand', e.target.value)}
          placeholder="echo Hello"
          disabled={disabled}
        />
        <p className="text-xs text-muted-foreground">{t('terminal.startupCommandHint')}</p>
      </div>

      <Separator />

      <div className="grid gap-3">
        <div className="grid gap-2">
          <Label htmlFor="terminal-profile-host">{t('terminal.terminalHostLabel')}</Label>
          <Select
            value={value.hostId || '__default__'}
            onValueChange={(next) => update('hostId', next === '__default__' ? '' : next)}
            disabled={disabled}
          >
            <SelectTrigger id="terminal-profile-host">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__default__">{t('terminal.terminalHostDefaultOption')}</SelectItem>
              {hosts.map((host) => (
                <SelectItem key={host.id} value={host.id}>
                  {host.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="terminal-profile-launch-mode">{t('terminal.launchModeExternal')}</Label>
          <Select
            value={value.launchMode}
            onValueChange={(next) => update('launchMode', next as LaunchMode)}
            disabled={disabled}
          >
            <SelectTrigger id="terminal-profile-launch-mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="external">{t('terminal.launchModeExternal')}</SelectItem>
              <SelectItem value="captured">{t('terminal.launchModeCaptured')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between rounded-md border px-3 py-2">
          <Label htmlFor="terminal-profile-keep-open" className="cursor-pointer">
            {t('terminal.keepOpenLabel')}
          </Label>
          <Switch
            id="terminal-profile-keep-open"
            checked={value.keepOpen}
            onCheckedChange={(next) => update('keepOpen', next)}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label>{t('terminal.profileColor')}</Label>
        <div className="flex items-center gap-2">
          {PROFILE_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              className={cn(
                'h-6 w-6 rounded-full border-2 transition-all',
                value.color === c.value ? 'border-foreground scale-110' : 'border-transparent',
                !c.value && 'bg-muted',
              )}
              style={c.value ? { backgroundColor: c.value } : undefined}
              onClick={() => update('color', c.value)}
              title={c.label}
              aria-label={`${t('terminal.profileColor')}: ${c.label}`}
              aria-pressed={value.color === c.value}
              disabled={disabled}
            />
          ))}
        </div>
        <div className="flex items-center gap-2 mt-1">
          <Input
            className="h-7 w-[120px] font-mono text-xs"
            value={value.color}
            onChange={(e) => update('color', e.target.value)}
            placeholder="#808080"
            maxLength={7}
            disabled={disabled}
          />
          {value.color && (
            <div
              className="h-6 w-6 rounded-full border"
              style={{ backgroundColor: value.color }}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="terminal-profile-group">{t('terminal.groupLabel')}</Label>
          <Input
            id="terminal-profile-group"
            value={value.group}
            onChange={(e) => update('group', e.target.value)}
            placeholder={t('terminal.groupPlaceholder')}
            disabled={disabled}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="terminal-profile-tags">{t('terminal.tagsLabel')}</Label>
          <Input
            id="terminal-profile-tags"
            value={value.tagsRaw}
            onChange={(e) => update('tagsRaw', e.target.value)}
            placeholder={t('terminal.tagsPlaceholder')}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-md border px-3 py-2">
        <Label htmlFor="terminal-profile-favorite" className="cursor-pointer">
          {t('terminal.favoriteLabel')}
        </Label>
        <Switch
          id="terminal-profile-favorite"
          checked={value.favorite}
          onCheckedChange={(next) => update('favorite', next)}
          disabled={disabled}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="terminal-profile-env-type">{t('terminal.envType')}</Label>
          <Input
            id="terminal-profile-env-type"
            value={value.envType}
            onChange={(e) => update('envType', e.target.value)}
            placeholder="node"
            disabled={disabled}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="terminal-profile-env-version">{t('terminal.envVersion')}</Label>
          <Input
            id="terminal-profile-env-version"
            value={value.envVersion}
            onChange={(e) => update('envVersion', e.target.value)}
            placeholder="20.11.0"
            disabled={disabled}
          />
        </div>
      </div>

      <Separator />

      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label>{t('terminal.envVars')}</Label>
          <div className="flex items-center gap-2">
            {envVarsHeaderSlot}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAddEnvVar}
              disabled={disabled}
            >
              <Plus className="h-3 w-3 mr-1" />
              {t('terminal.addEnvVar')}
            </Button>
          </div>
        </div>
        {value.envVars.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <span className="flex-1">{t('terminal.envVarKey')}</span>
            <span className="w-3" />
            <span className="flex-1">{t('terminal.envVarValue')}</span>
            <span className="w-8" />
          </div>
        )}
        {value.envVars.length > 0 && (
          <div className="space-y-2">
            {value.envVars.map(([key, val], i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  className="font-mono text-xs flex-1"
                  value={key}
                  onChange={(e) => updateEnvVar(i, 0, e.target.value)}
                  placeholder="KEY"
                  disabled={disabled}
                />
                <span className="text-muted-foreground">=</span>
                <Input
                  className="font-mono text-xs flex-1"
                  value={val}
                  onChange={(e) => updateEnvVar(i, 1, e.target.value)}
                  placeholder="value"
                  disabled={disabled}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive shrink-0"
                  onClick={() => handleRemoveEnvVar(i)}
                  disabled={disabled}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">{t('terminal.envVarsHint')}</p>
      </div>
    </div>
  );
}
