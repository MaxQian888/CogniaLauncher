"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Variable, Plus, X, Loader2, Save } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { EnvVarKvEditor } from "@/components/envvar/shared/env-var-kv-editor";

interface ProjectEnvEditorProps {
  vars: Record<string, string>;
  unset: string[];
  files: string[];
  pathAdd: string[];
  onSave: (
    vars: Record<string, string>,
    unset: string[],
    files: string[],
    pathAdd: string[],
  ) => Promise<unknown>;
}

/** A removable-chip list editor for dotenv files / PATH additions. */
function StringListEditor({
  label,
  items,
  placeholder,
  onChange,
}: {
  label: string;
  items: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const { t } = useLocale();
  const [draft, setDraft] = useState("");

  const add = useCallback(() => {
    const value = draft.trim();
    if (!value || items.includes(value)) return;
    onChange([...items, value]);
    setDraft("");
  }, [draft, items, onChange]);

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <Badge key={item} variant="secondary" className="gap-1 font-mono text-xs">
              {item}
              <button
                type="button"
                onClick={() => onChange(items.filter((i) => i !== item))}
                aria-label={`${t("common.delete")} ${item}`}
                className="ml-0.5 rounded-sm hover:text-destructive"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="h-8 font-mono text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={add}
          className="gap-1"
        >
          <Plus className="h-3.5 w-3.5" />
          {t("common.add")}
        </Button>
      </div>
    </div>
  );
}

/**
 * Editable cognia.toml `[env]` block: static variables (reusing the shared kv
 * editor), dotenv files and PATH additions, persisted via the project's
 * `setEnv` write-back. Editing the block re-triggers the trust prompt on next
 * activation (the security surface changed).
 */
export function ProjectEnvEditor({
  vars,
  unset,
  files,
  pathAdd,
  onSave,
}: ProjectEnvEditorProps) {
  const { t } = useLocale();
  const [draftVars, setDraftVars] = useState<Record<string, string>>(vars);
  const [draftUnset, setDraftUnset] = useState<string[]>(unset);
  const [draftFiles, setDraftFiles] = useState<string[]>(files);
  const [draftPath, setDraftPath] = useState<string[]>(pathAdd);
  const [saving, setSaving] = useState(false);

  const items = Object.entries(draftVars).map(([key, value]) => ({
    key,
    value,
    enabled: true,
  }));

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await onSave(draftVars, draftUnset, draftFiles, draftPath);
    } finally {
      setSaving(false);
    }
  }, [draftVars, draftUnset, draftFiles, draftPath, onSave]);

  return (
    <div className="space-y-3 rounded-md border p-3" data-testid="project-env-editor">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Variable className="h-3.5 w-3.5" />
        {t("projects.env.title")}
      </div>

      <EnvVarKvEditor
        items={items}
        onAdd={({ key, value }) =>
          setDraftVars((prev) => ({ ...prev, [key]: value }))
        }
        onDelete={(key) =>
          setDraftVars((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
          })
        }
        showCopy={false}
        labels={{
          empty: t("projects.env.noVars"),
          keyPlaceholder: t("projects.env.key"),
          valuePlaceholder: t("projects.env.value"),
          add: t("common.add"),
          delete: t("envvar.actions.delete"),
        }}
      />

      <StringListEditor
        label={t("projects.env.unsetVars")}
        items={draftUnset}
        placeholder="LEGACY_VAR"
        onChange={setDraftUnset}
      />
      <StringListEditor
        label={t("projects.env.dotenvFiles")}
        items={draftFiles}
        placeholder=".env"
        onChange={setDraftFiles}
      />
      <StringListEditor
        label={t("projects.env.pathAdditions")}
        items={draftPath}
        placeholder="./bin"
        onChange={setDraftPath}
      />

      <div className="flex justify-end">
        <Button size="sm" onClick={() => void handleSave()} disabled={saving} className="gap-1.5">
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          {t("projects.env.save")}
        </Button>
      </div>
    </div>
  );
}
