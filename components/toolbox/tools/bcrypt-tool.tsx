'use client';

import { useCallback, useState } from 'react';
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
import {
  ToolActionRow,
  ToolOptionGroup,
  ToolOutputBlock,
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolPreferences } from '@/hooks/toolbox/use-tool-preferences';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { Lock, ShieldCheck, ShieldX } from 'lucide-react';
import type { ToolComponentProps } from '@/types/toolbox';

const MIN_ROUNDS = 4;
const MAX_ROUNDS = 15;

const DEFAULT_PREFERENCES = {
  mode: 'hash',
  rounds: 10,
} as const;

export default function BcryptTool({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const { preferences, setPreferences } = useToolPreferences('bcrypt-tool', DEFAULT_PREFERENCES);
  const [plainText, setPlainText] = useState('');
  const [existingHash, setExistingHash] = useState('');
  const [output, setOutput] = useState('');
  const [matchResult, setMatchResult] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const isHashMode = preferences.mode === 'hash';

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setPlainText, getOutput });

  const rounds = Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, Number(preferences.rounds) || 10));

  const handleHash = useCallback(async () => {
    setError(null);
    setOutput('');
    if (!plainText) {
      setError(t('toolbox.tools.bcryptTool.missingInput'));
      return;
    }
    if (plainText.length > TOOLBOX_LIMITS.converterChars) {
      setError(
        t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
      );
      return;
    }
    setRunning(true);
    try {
      const bcrypt = (await import('bcryptjs')).default;
      const hash = await bcrypt.hash(plainText, rounds);
      setOutput(hash);
    } catch {
      setError(t('toolbox.tools.bcryptTool.hashFailed'));
    } finally {
      setRunning(false);
    }
  }, [plainText, rounds, t]);

  const handleVerify = useCallback(async () => {
    setError(null);
    setMatchResult(null);
    if (!plainText || !existingHash) {
      setError(t('toolbox.tools.bcryptTool.missingInput'));
      return;
    }
    setRunning(true);
    try {
      const bcrypt = (await import('bcryptjs')).default;
      const isMatch = await bcrypt.compare(plainText, existingHash.trim());
      setMatchResult(isMatch);
    } catch {
      setError(t('toolbox.tools.bcryptTool.verifyFailed'));
    } finally {
      setRunning(false);
    }
  }, [plainText, existingHash, t]);

  const handleRun = useCallback(() => {
    if (isHashMode) {
      void handleHash();
    } else {
      void handleVerify();
    }
  }, [isHashMode, handleHash, handleVerify]);

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.bcryptTool.options')}>
          <ToolOptionGroup>
            <div className="flex items-center gap-2">
              <Label className="text-xs">{t('toolbox.tools.bcryptTool.mode')}</Label>
              <Select
                value={preferences.mode}
                onValueChange={(value) => {
                  setPreferences({ mode: value });
                  setOutput('');
                  setMatchResult(null);
                  setError(null);
                }}
              >
                <SelectTrigger className="w-32 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hash">{t('toolbox.tools.bcryptTool.modeHash')}</SelectItem>
                  <SelectItem value="verify">{t('toolbox.tools.bcryptTool.modeVerify')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {isHashMode && (
              <div className="flex items-center gap-2">
                <Label htmlFor="bcrypt-rounds" className="text-xs">
                  {t('toolbox.tools.bcryptTool.rounds')}
                </Label>
                <Input
                  id="bcrypt-rounds"
                  type="number"
                  min={MIN_ROUNDS}
                  max={MAX_ROUNDS}
                  value={rounds}
                  onChange={(e) =>
                    setPreferences({
                      rounds: Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, Number(e.target.value) || MIN_ROUNDS)),
                    })
                  }
                  className="h-8 w-20 font-mono"
                />
              </div>
            )}
          </ToolOptionGroup>
        </ToolSection>

        <ToolSection
          title={
            isHashMode
              ? t('toolbox.tools.bcryptTool.plainTextInput')
              : t('toolbox.tools.bcryptTool.plainTextToVerify')
          }
        >
          <ToolTextArea
            label={
              isHashMode
                ? t('toolbox.tools.bcryptTool.plainTextInput')
                : t('toolbox.tools.bcryptTool.plainTextToVerify')
            }
            value={plainText}
            onChange={setPlainText}
            placeholder={t('toolbox.tools.bcryptTool.plainTextPlaceholder')}
            showPaste
            showClear
            rows={3}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {!isHashMode && (
          <ToolSection title={t('toolbox.tools.bcryptTool.existingHash')}>
            <ToolTextArea
              label={t('toolbox.tools.bcryptTool.existingHash')}
              value={existingHash}
              onChange={setExistingHash}
              placeholder={t('toolbox.tools.bcryptTool.existingHashPlaceholder')}
              showPaste
              showClear
              rows={2}
            />
          </ToolSection>
        )}

        <ToolActionRow>
          <Button onClick={handleRun} size="sm" className="gap-1.5" disabled={running}>
            <Lock className="h-3.5 w-3.5" />
            {running
              ? t('toolbox.tools.bcryptTool.running')
              : isHashMode
                ? t('toolbox.tools.bcryptTool.hashButton')
                : t('toolbox.tools.bcryptTool.verifyButton')}
          </Button>
        </ToolActionRow>

        {error && <ToolValidationMessage message={error} />}

        {isHashMode && output && (
          <ToolSection title={t('toolbox.tools.bcryptTool.hashOutput')}>
            <ToolOutputBlock value={output} breakAll />
          </ToolSection>
        )}

        {!isHashMode && matchResult !== null && (
          <div className="flex items-center gap-2 text-sm">
            {matchResult ? (
              <>
                <ShieldCheck className="h-4 w-4 text-green-500" />
                <span className="text-green-600 dark:text-green-400">
                  {t('toolbox.tools.bcryptTool.matchFound')}
                </span>
              </>
            ) : (
              <>
                <ShieldX className="h-4 w-4 text-red-500" />
                <span className="text-red-600 dark:text-red-400">
                  {t('toolbox.tools.bcryptTool.noMatch')}
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
