'use client';

import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Bookmark,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Play,
  Save,
  Terminal,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { writeClipboard } from '@/lib/clipboard';
import { useLocale } from '@/components/providers/locale-provider';
import type {
  LaunchResult,
  ShellInfo,
  TerminalEnvVarSummary,
  TerminalProfile,
  TerminalHostInfo,
} from '@/types/tauri';
import {
  TerminalProfileForm,
  formValueToProfile,
  isProfileFormValid,
  isWslShell,
  profileToFormValue,
  type TerminalProfileFormValue,
} from '@/components/terminal/terminal-profile-form';
import { useWslDistros } from '@/hooks/terminal/use-wsl-distros';
import { ProfileEnvImportDialog } from './profile-env-import-dialog';

interface TerminalProfileDetailProps {
  profile: TerminalProfile | null;
  shells: ShellInfo[];
  /** Detected terminal hosts for the per-profile host selector. */
  hosts?: TerminalHostInfo[];
  launchingProfileId?: string | null;
  lastLaunchResult?: { profileId: string; result: LaunchResult } | null;
  onLaunch: (id: string) => void;
  /** Optional secondary "run once" (captured output) action. */
  onRunOnce?: (id: string) => void;
  onSave: (profile: TerminalProfile) => Promise<void> | void;
  onDelete: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onSaveAsTemplate?: (id: string) => void;
  onOpenInDialog?: (profile: TerminalProfile) => void;
  onClearLaunchResult?: () => void;
  /** Current shell env vars (from the terminal hook). */
  shellEnvVars?: TerminalEnvVarSummary[];
  /** Refresh shell env vars. */
  onFetchShellEnvVars?: () => Promise<unknown> | void;
  /** Reveal a masked env var. */
  onRevealShellEnvVar?: (key: string) => Promise<string | null>;
}

function valuesEqual(a: TerminalProfileFormValue, b: TerminalProfileFormValue): boolean {
  if (a.name !== b.name) return false;
  if (a.shellId !== b.shellId) return false;
  if (a.argsRaw !== b.argsRaw) return false;
  if (a.cwd !== b.cwd) return false;
  if (a.startupCommand !== b.startupCommand) return false;
  if (a.envType !== b.envType) return false;
  if (a.envVersion !== b.envVersion) return false;
  if (a.color !== b.color) return false;
  if (a.hostId !== b.hostId) return false;
  if (a.keepOpen !== b.keepOpen) return false;
  if (a.launchMode !== b.launchMode) return false;
  if (a.group !== b.group) return false;
  if (a.tagsRaw !== b.tagsRaw) return false;
  if (a.favorite !== b.favorite) return false;
  if (a.envVars.length !== b.envVars.length) return false;
  for (let i = 0; i < a.envVars.length; i += 1) {
    if (a.envVars[i][0] !== b.envVars[i][0]) return false;
    if (a.envVars[i][1] !== b.envVars[i][1]) return false;
  }
  return true;
}

export function TerminalProfileDetail({
  profile,
  shells,
  hosts = [],
  launchingProfileId = null,
  lastLaunchResult = null,
  onLaunch,
  onRunOnce,
  onSave,
  onDelete,
  onDuplicate,
  onSaveAsTemplate,
  onOpenInDialog,
  onClearLaunchResult,
  shellEnvVars = [],
  onFetchShellEnvVars,
  onRevealShellEnvVar,
}: TerminalProfileDetailProps) {
  const { t } = useLocale();
  const fallbackShellId = shells[0]?.id ?? '';
  const baselineValue = useMemo(
    () => profileToFormValue(profile, fallbackShellId),
    [profile, fallbackShellId],
  );

  const [value, setValue] = useState<TerminalProfileFormValue>(baselineValue);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [envImportOpen, setEnvImportOpen] = useState(false);
  const [envImportLoading, setEnvImportLoading] = useState(false);

  const selectedShellInfo = shells.find((s) => s.id === value.shellId);
  const isWsl = isWslShell(selectedShellInfo ?? null);
  const { distros: wslDistros, loading: wslDistrosLoading } = useWslDistros({ enabled: isWsl });

  const handleImportEnv = async (entries: [string, string][]) => {
    if (entries.length === 0) return;
    const map = new Map<string, string>(value.envVars);
    for (const [key, val] of entries) {
      map.set(key, val);
    }
    setValue({ ...value, envVars: Array.from(map.entries()) as [string, string][] });
    toast.success(t('terminal.importEnvSuccess', { count: entries.length }));
  };

  const handleRefreshEnv = async () => {
    if (!onFetchShellEnvVars) return;
    setEnvImportLoading(true);
    try {
      await onFetchShellEnvVars();
    } finally {
      setEnvImportLoading(false);
    }
  };

  useEffect(() => {
    setValue(baselineValue);
    setTouched(false);
  }, [baselineValue, profile?.id]);

  const dirty = !valuesEqual(value, baselineValue);
  const valid = isProfileFormValid(value, shells);
  const isDraft = !profile?.id;
  const isLaunching = !!profile && launchingProfileId === profile.id;

  const launchResultForThis =
    profile && lastLaunchResult && lastLaunchResult.profileId === profile.id
      ? lastLaunchResult
      : null;

  const handleSave = async () => {
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    try {
      await onSave(formValueToProfile(value, profile));
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return (
      <div className="flex h-full min-h-[280px] items-center justify-center px-6">
        <Empty className="border-dashed py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Terminal />
            </EmptyMedia>
            <EmptyTitle className="text-sm font-normal text-muted-foreground">
              {t('terminal.profileDetailEmpty')}
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 px-4 py-3">
        {/* Header / action bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold truncate">
              {isDraft ? t('terminal.createProfile') : (value.name.trim() || profile.name)}
            </h3>
            <p className="text-xs text-muted-foreground truncate">
              {isDraft
                ? t('terminal.profileDescription')
                : `${profile.shellId}${profile.envType ? ` · ${profile.envType}${profile.envVersion ? ` ${profile.envVersion}` : ''}` : ''}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {dirty && (
              <Badge variant="outline" className="border-amber-500/50 text-amber-500 text-[10px]">
                {t('terminal.unsaved')}
              </Badge>
            )}
            {!isDraft && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => onLaunch(profile.id)}
                disabled={isLaunching}
              >
                {isLaunching ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Play className="mr-1 h-3 w-3" />}
                {t('terminal.launch')}
              </Button>
            )}
            {!isDraft && onRunOnce && (
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => onRunOnce(profile.id)}
                disabled={isLaunching}
              >
                {t('terminal.runOnce')}
              </Button>
            )}
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={handleSave}
              disabled={saving || !valid || (!dirty && !isDraft)}
            >
              {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
              {isDraft ? t('terminal.create') : t('terminal.save')}
            </Button>
          </div>
        </div>

        {/* Form body */}
        <TerminalProfileForm
          value={value}
          onChange={setValue}
          shells={shells}
          hosts={hosts}
          touched={touched}
          disabled={saving}
          wslDistros={wslDistros}
          wslDistrosLoading={wslDistrosLoading}
          envVarsHeaderSlot={
            onFetchShellEnvVars ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setEnvImportOpen(true)}
                disabled={saving}
              >
                <Download className="mr-1 h-3 w-3" />
                {t('terminal.importEnvFromShell')}
              </Button>
            ) : undefined
          }
        />

        {/* Launch Result */}
        {launchResultForThis && (
          <Card aria-live="polite">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t('terminal.lastLaunchResult')}</CardTitle>
              <CardDescription>
                <Badge variant={launchResultForThis.result.success ? 'secondary' : 'destructive'} className="mr-2">
                  {launchResultForThis.result.success ? t('terminal.launchSuccess') : t('terminal.launchFailed')}
                </Badge>
                <Badge variant="outline">
                  {t('terminal.exitCode')}: {launchResultForThis.result.exitCode}
                </Badge>
                {onClearLaunchResult && (
                  <Button variant="ghost" size="sm" className="ml-2" onClick={onClearLaunchResult}>
                    {t('terminal.clearLaunchResult')}
                  </Button>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Collapsible defaultOpen>
                <div className="flex items-center justify-between">
                  <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
                    <ChevronDown className="h-3 w-3 transition-transform [[data-state=closed]_&]:rotate-(-90)" />
                    stdout
                  </CollapsibleTrigger>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={async () => {
                      await writeClipboard(launchResultForThis.result.stdout || '');
                      toast.success(t('terminal.copied'));
                    }}
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
                <CollapsibleContent>
                  <pre className="max-h-40 overflow-auto rounded-md border bg-muted/30 p-2 text-xs whitespace-pre-wrap mt-1">
                    {launchResultForThis.result.stdout || t('terminal.noOutput')}
                  </pre>
                </CollapsibleContent>
              </Collapsible>
              <Collapsible defaultOpen>
                <div className="flex items-center justify-between">
                  <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
                    <ChevronDown className="h-3 w-3 transition-transform [[data-state=closed]_&]:rotate-(-90)" />
                    stderr
                  </CollapsibleTrigger>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={async () => {
                      await writeClipboard(launchResultForThis.result.stderr || '');
                      toast.success(t('terminal.copied'));
                    }}
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
                <CollapsibleContent>
                  <pre className="max-h-40 overflow-auto rounded-md border bg-muted/30 p-2 text-xs whitespace-pre-wrap mt-1">
                    {launchResultForThis.result.stderr || t('terminal.noOutput')}
                  </pre>
                </CollapsibleContent>
              </Collapsible>
            </CardContent>
          </Card>
        )}

        {/* Danger zone / secondary actions */}
        {!isDraft && (
          <>
            <Separator />
            <div className="flex flex-wrap items-center gap-2">
              {onDuplicate && (
                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onDuplicate(profile.id)}>
                  <Copy className="mr-1 h-3 w-3" />
                  {t('terminal.duplicate')}
                </Button>
              )}
              {onSaveAsTemplate && (
                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onSaveAsTemplate(profile.id)}>
                  <Bookmark className="mr-1 h-3 w-3" />
                  {t('terminal.saveAsTemplate')}
                </Button>
              )}
              {onOpenInDialog && (
                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onOpenInDialog(profile)}>
                  <ExternalLink className="mr-1 h-3 w-3" />
                  {t('terminal.openInDialog')}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className={cn('h-8 text-xs text-destructive hover:text-destructive ml-auto')}
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="mr-1 h-3 w-3" />
                {t('terminal.delete')}
              </Button>
            </div>
          </>
        )}

        <ProfileEnvImportDialog
          open={envImportOpen}
          onOpenChange={setEnvImportOpen}
          shellEnvVars={shellEnvVars}
          loading={envImportLoading}
          onRefresh={onFetchShellEnvVars ? handleRefreshEnv : undefined}
          onReveal={onRevealShellEnvVar}
          existingKeys={value.envVars.map(([k]) => k).filter(Boolean)}
          onImport={(entries) => void handleImportEnv(entries)}
        />

        <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('terminal.confirmDelete')}</AlertDialogTitle>
              <AlertDialogDescription>{t('terminal.confirmDeleteDesc')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('terminal.cancel')}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (!profile.id) return;
                  onDelete(profile.id);
                  setDeleteOpen(false);
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {t('terminal.delete')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </ScrollArea>
  );
}
