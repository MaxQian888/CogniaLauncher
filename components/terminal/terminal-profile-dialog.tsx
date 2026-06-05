'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  TerminalProfileForm,
  formValueToProfile,
  isProfileFormValid,
  isWslShell,
  profileToFormValue,
  type TerminalProfileFormValue,
} from './terminal-profile-form';
import type { ShellInfo, TerminalProfile } from '@/types/tauri';
import { useLocale } from '@/components/providers/locale-provider';
import { useWslDistros } from '@/hooks/terminal/use-wsl-distros';

interface TerminalProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile?: TerminalProfile | null;
  shells: ShellInfo[];
  onSave: (profile: TerminalProfile) => void;
  fromTemplate?: TerminalProfile | null;
}

function resolveInitialValue(
  profile: TerminalProfile | null | undefined,
  fromTemplate: TerminalProfile | null | undefined,
  shells: ShellInfo[],
): TerminalProfileFormValue {
  const source = profile ?? fromTemplate ?? null;
  const fallbackShellId = shells[0]?.id ?? '';
  const initial = profileToFormValue(source, fallbackShellId);
  if (initial.shellId && !shells.some((shell) => shell.id === initial.shellId)) {
    initial.shellId = fallbackShellId;
  }
  return initial;
}

interface DialogBodyProps {
  profile?: TerminalProfile | null;
  fromTemplate?: TerminalProfile | null;
  shells: ShellInfo[];
  open: boolean;
  onSubmit: (profile: TerminalProfile) => void;
  onCancel: () => void;
}

/**
 * Internal body that owns the form state. Mounted with a key derived from the
 * profile/template identity so switching profiles cleanly re-initializes state
 * without a setState-in-effect anti-pattern.
 */
function TerminalProfileDialogBody({
  profile,
  fromTemplate,
  shells,
  open,
  onSubmit,
  onCancel,
}: DialogBodyProps) {
  const { t } = useLocale();
  const isEdit = !!profile?.id;

  const [value, setValue] = useState<TerminalProfileFormValue>(() =>
    resolveInitialValue(profile, fromTemplate, shells),
  );
  const [touched, setTouched] = useState(false);

  const valid = isProfileFormValid(value, shells);
  const selectedShell = shells.find((s) => s.id === value.shellId);
  const isWsl = isWslShell(selectedShell ?? null);
  const { distros: wslDistros, loading: wslDistrosLoading } = useWslDistros({
    enabled: open && isWsl,
  });

  const handleSave = () => {
    setTouched(true);
    if (!valid) return;
    onSubmit(formValueToProfile(value, profile));
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {isEdit ? t('terminal.editProfile') : t('terminal.createProfile')}
        </DialogTitle>
        <DialogDescription>{t('terminal.profileDescription')}</DialogDescription>
      </DialogHeader>

      <ScrollArea className="max-h-[60vh] pr-4">
        <TerminalProfileForm
          value={value}
          onChange={setValue}
          shells={shells}
          touched={touched}
          wslDistros={wslDistros}
          wslDistrosLoading={wslDistrosLoading}
        />
      </ScrollArea>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          {t('terminal.cancel')}
        </Button>
        <Button onClick={handleSave} disabled={!valid}>
          {isEdit ? t('terminal.save') : t('terminal.create')}
        </Button>
      </DialogFooter>
    </>
  );
}

export function TerminalProfileDialog({
  open,
  onOpenChange,
  profile,
  shells,
  onSave,
  fromTemplate,
}: TerminalProfileDialogProps) {
  // Re-mount the body whenever the target profile / template / shell list
  // changes so its useState reinitializes from the new source.
  const bodyKey = `${profile?.id ?? 'new'}:${fromTemplate?.name ?? 'none'}:${shells.map((s) => s.id).join('|')}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[85vh]">
        <TerminalProfileDialogBody
          key={bodyKey}
          profile={profile}
          fromTemplate={fromTemplate}
          shells={shells}
          open={open}
          onSubmit={(next) => {
            onSave(next);
            onOpenChange(false);
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
