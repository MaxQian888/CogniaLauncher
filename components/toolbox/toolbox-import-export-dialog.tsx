'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Loader2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLocale } from '@/components/providers/locale-provider';
import { useCopyToClipboard } from '@/hooks/shared/use-clipboard';
import { useToolboxImportExport } from '@/hooks/toolbox/use-toolbox-import-export';
import {
  summarizeToolboxPayload,
  TOOLBOX_CONFIG_SECTIONS,
  type ToolboxConfigPayload,
  type ToolboxConfigSectionKey,
  type ToolboxConfigSectionSelection,
} from '@/lib/toolbox/import-export-schema';

const SECTION_LABEL_KEY: Record<ToolboxConfigSectionKey, string> = {
  favorites: 'toolbox.importExport.sections.favorites',
  recentTools: 'toolbox.importExport.sections.recentTools',
  toolPreferences: 'toolbox.importExport.sections.toolPreferences',
  viewMode: 'toolbox.importExport.sections.viewMode',
  assistancePanels: 'toolbox.importExport.sections.assistancePanels',
};

function allSelected(value: boolean): ToolboxConfigSectionSelection {
  return {
    favorites: value,
    recentTools: value,
    toolPreferences: value,
    viewMode: value,
    assistancePanels: value,
  };
}

export interface ToolboxImportExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: 'export' | 'import';
}

export function ToolboxImportExportDialog({
  open,
  onOpenChange,
  defaultTab = 'export',
}: ToolboxImportExportDialogProps) {
  const { t } = useLocale();
  const { copied, copy, paste } = useCopyToClipboard();
  const {
    busy,
    serializeConfig,
    exportConfig,
    parseConfigText,
    importConfigFromFile,
    applyConfig,
  } = useToolboxImportExport();

  // ── Export state ──
  const [exportSections, setExportSections] = useState<ToolboxConfigSectionSelection>(
    allSelected(true),
  );
  const exportPreview = useMemo(
    () => (open ? serializeConfig(exportSections) : ''),
    [open, serializeConfig, exportSections],
  );

  // ── Import state ──
  const [importText, setImportText] = useState('');
  const [importPayload, setImportPayload] = useState<ToolboxConfigPayload | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importSections, setImportSections] = useState<ToolboxConfigSectionSelection>(
    allSelected(true),
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importSummary = useMemo(
    () => (importPayload ? summarizeToolboxPayload(importPayload) : []),
    [importPayload],
  );

  const validateText = useCallback(
    (text: string) => {
      setImportText(text);
      if (!text.trim()) {
        setImportPayload(null);
        setImportErrors([]);
        return;
      }
      const result = parseConfigText(text);
      if (result.ok && result.payload) {
        setImportPayload(result.payload);
        setImportErrors([]);
      } else {
        setImportPayload(null);
        setImportErrors(result.errors ?? []);
      }
    },
    [parseConfigText],
  );

  const handleFileUpload = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const result = await importConfigFromFile(file);
      if (result.ok && result.payload) {
        setImportText(JSON.stringify(result.payload, null, 2));
        setImportPayload(result.payload);
        setImportErrors([]);
      } else {
        setImportPayload(null);
        setImportErrors(result.errors ?? []);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    [importConfigFromFile],
  );

  const handlePasteFromClipboard = useCallback(async () => {
    const text = await paste();
    if (text?.trim()) validateText(text);
  }, [paste, validateText]);

  const handleApplyImport = useCallback(() => {
    if (!importPayload) return;
    const applied = applyConfig(importPayload, importSections);
    toast.success(t('toolbox.importExport.successImport', { count: applied }));
    setImportText('');
    setImportPayload(null);
    onOpenChange(false);
  }, [applyConfig, importPayload, importSections, onOpenChange, t]);

  const handleExport = useCallback(async () => {
    const result = await exportConfig(exportSections);
    if (result) {
      toast.success(t('toolbox.importExport.successExport'), { description: result });
    }
  }, [exportConfig, exportSections, t]);

  const renderSectionCheckboxes = (
    selection: ToolboxConfigSectionSelection,
    setSelection: React.Dispatch<React.SetStateAction<ToolboxConfigSectionSelection>>,
    idPrefix: string,
    disabledKeys?: Set<ToolboxConfigSectionKey>,
  ) => (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {TOOLBOX_CONFIG_SECTIONS.map((key) => {
        const disabled = disabledKeys?.has(key) ?? false;
        return (
          <div key={key} className="flex items-center gap-2">
            <Checkbox
              id={`${idPrefix}-${key}`}
              checked={selection[key] && !disabled}
              disabled={disabled}
              onCheckedChange={(checked) =>
                setSelection((prev) => ({ ...prev, [key]: checked === true }))
              }
            />
            <Label
              htmlFor={`${idPrefix}-${key}`}
              className={disabled ? 'cursor-default opacity-50' : 'cursor-pointer'}
            >
              {t(SECTION_LABEL_KEY[key])}
            </Label>
          </div>
        );
      })}
    </div>
  );

  const missingImportSections = useMemo(() => {
    const missing = new Set<ToolboxConfigSectionKey>();
    for (const summary of importSummary) {
      if (!summary.present) missing.add(summary.key);
    }
    return missing;
  }, [importSummary]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" data-testid="toolbox-import-export-dialog">
        <DialogHeader>
          <DialogTitle>{t('toolbox.importExport.title')}</DialogTitle>
          <DialogDescription>{t('toolbox.importExport.description')}</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue={defaultTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="export" className="gap-1.5" data-testid="toolbox-ie-tab-export">
              <Download className="h-3.5 w-3.5" />
              {t('toolbox.importExport.tabExport')}
            </TabsTrigger>
            <TabsTrigger value="import" className="gap-1.5" data-testid="toolbox-ie-tab-import">
              <Upload className="h-3.5 w-3.5" />
              {t('toolbox.importExport.tabImport')}
            </TabsTrigger>
          </TabsList>

          {/* ── EXPORT ── */}
          <TabsContent value="export" className="mt-3 space-y-3">
            {renderSectionCheckboxes(exportSections, setExportSections, 'toolbox-export')}
            <Alert className="border-dashed">
              <AlertDescription className="text-xs">
                {t('toolbox.importExport.exportNotice')}
              </AlertDescription>
            </Alert>
            <Textarea
              value={exportPreview}
              readOnly
              data-testid="toolbox-export-preview"
              className="min-h-36 font-mono text-xs"
            />
            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                className="gap-1.5"
                data-testid="toolbox-export-copy"
                onClick={() => copy(exportPreview)}
                disabled={busy}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? t('toolbox.actions.copied') : t('toolbox.importExport.copyJson')}
              </Button>
              <Button
                className="gap-1.5"
                data-testid="toolbox-export-download"
                onClick={handleExport}
                disabled={busy}
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {t('toolbox.importExport.downloadFile')}
              </Button>
            </DialogFooter>
          </TabsContent>

          {/* ── IMPORT ── */}
          <TabsContent value="import" className="mt-3 space-y-3">
            <div className="flex items-center justify-between">
              <Label>{t('toolbox.importExport.previewTitle')}</Label>
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                  data-testid="toolbox-import-file-input"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1"
                  data-testid="toolbox-import-pick-file"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3 w-3" />
                  {t('toolbox.importExport.pickFile')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1"
                  data-testid="toolbox-import-paste"
                  onClick={handlePasteFromClipboard}
                >
                  <ClipboardPaste className="h-3 w-3" />
                  {t('toolbox.importExport.pasteFromClipboard')}
                </Button>
              </div>
            </div>

            <Textarea
              value={importText}
              onChange={(event) => validateText(event.target.value)}
              placeholder='{"version":1,"exportedAt":"..."}'
              data-testid="toolbox-import-textarea"
              className="min-h-36 font-mono text-xs"
            />

            {importErrors.length > 0 && (
              <Alert variant="destructive" data-testid="toolbox-import-errors">
                <AlertDescription className="text-xs">
                  {t('toolbox.importExport.invalidPayload')}: {importErrors.join('; ')}
                </AlertDescription>
              </Alert>
            )}

            {importPayload && (
              <div className="space-y-2" data-testid="toolbox-import-summary">
                <div className="flex flex-wrap items-center gap-1.5">
                  {importSummary
                    .filter((summary) => summary.present)
                    .map((summary) => (
                      <Badge
                        key={summary.key}
                        variant="outline"
                        className="gap-1 border-green-500/20 bg-green-500/10 text-[10px] text-green-600 dark:text-green-400"
                      >
                        {t(SECTION_LABEL_KEY[summary.key])}
                        {summary.itemCount !== null ? ` (${summary.itemCount})` : ''}
                      </Badge>
                    ))}
                  <Badge variant="secondary" className="text-[10px]">
                    {t('toolbox.importExport.exportedAt')}: {importPayload.exportedAt}
                  </Badge>
                </div>
                {renderSectionCheckboxes(
                  importSections,
                  setImportSections,
                  'toolbox-import',
                  missingImportSections,
                )}
              </div>
            )}

            <DialogFooter>
              <Button
                data-testid="toolbox-import-apply"
                onClick={handleApplyImport}
                disabled={!importPayload || busy}
              >
                {t('toolbox.importExport.apply')}
              </Button>
            </DialogFooter>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
