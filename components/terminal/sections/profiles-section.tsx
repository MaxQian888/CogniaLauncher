'use client';

import { useCallback, useMemo, useState } from 'react';
import { TerminalProfileList } from '@/components/terminal/terminal-profile-list';
import { TerminalProfileDetail } from '@/components/terminal/profile-detail/terminal-profile-detail';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTerminalStore } from '@/lib/stores/terminal';
import {
  collectTags,
  groupProfiles,
} from '@/lib/terminal/profile-organization';
import type {
  LaunchResult,
  ShellInfo,
  TerminalEnvVarSummary,
  TerminalProfile,
  TerminalHostInfo,
} from '@/types/tauri';

const DRAFT_ID_PREFIX = '__draft__';

export interface ProfilesSectionTerminal {
  profiles: TerminalProfile[];
  shells: ShellInfo[];
  hosts: TerminalHostInfo[];
  shellEnvVars: TerminalEnvVarSummary[];
  fetchShellEnvVars: () => Promise<unknown> | void;
  revealShellEnvVar: (key: string) => Promise<string | null>;
  launchProfile: (id: string) => Promise<unknown> | void;
  launchProfileExternal: (id: string) => Promise<unknown> | void;
  createProfile: (profile: TerminalProfile) => Promise<string | undefined>;
  updateProfile: (profile: TerminalProfile) => Promise<void>;
  deleteProfile: (id: string) => Promise<unknown> | void;
  setDefaultProfile: (id: string) => Promise<unknown> | void;
  duplicateProfile: (id: string) => Promise<unknown> | void;
  exportProfiles: () => Promise<string | null>;
  importProfiles: (json: string, merge: boolean) => Promise<number | void>;
  launchingProfileId: string | null;
  lastLaunchResult: { profileId: string; result: LaunchResult } | null;
  clearLaunchResult: () => void;
  /** Optional map of profileId → ISO timestamp of last launch (provided once Phase 4 store extension lands). */
  lastLaunchAtById?: Record<string, string>;
}

interface ProfilesSectionProps {
  terminal: ProfilesSectionTerminal;
  onEdit: (profile: TerminalProfile) => void;
  /**
   * Legacy "open create dialog" callback. Retained for parent compatibility but unused
   * — the section now creates drafts inline via the detail panel.
   */
  onCreateNew?: () => void;
  onFromTemplate: () => void;
  onSaveAsTemplate: (profileId: string) => void;
  onExportAll: () => Promise<void>;
  t: (key: string, params?: Record<string, string | number>) => string;
}

function createDraftProfile(shells: ShellInfo[]): TerminalProfile {
  return {
    id: `${DRAFT_ID_PREFIX}${Date.now()}`,
    name: '',
    shellId: shells[0]?.id ?? '',
    args: [],
    envVars: {},
    cwd: null,
    startupCommand: null,
    envType: null,
    envVersion: null,
    color: null,
    isDefault: false,
    createdAt: '',
    updatedAt: '',
  };
}

function isDraftId(id: string | null | undefined): boolean {
  return !!id && id.startsWith(DRAFT_ID_PREFIX);
}

export function ProfilesSection({
  terminal,
  onEdit,
  onFromTemplate,
  onSaveAsTemplate,
  onExportAll,
  t,
}: ProfilesSectionProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftProfile, setDraftProfile] = useState<TerminalProfile | null>(null);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<string>('__all__');
  const storeLastLaunchAtById = useTerminalStore((s) => s.lastLaunchAtById);
  const storeRecentIds = useTerminalStore((s) => s.recentlyLaunchedIds);
  const lastLaunchAtById = terminal.lastLaunchAtById ?? storeLastLaunchAtById;

  const allTags = useMemo(() => collectTags(terminal.profiles), [terminal.profiles]);

  // Filter + order profiles: favorites first, then recent, then named groups,
  // then ungrouped. Drafts (being created) always stay visible at the top.
  const orderedProfiles = useMemo(() => {
    const draft = terminal.profiles.find((p) => isDraftId(p.id));
    const groups = groupProfiles(terminal.profiles, storeRecentIds, {
      query,
      tag: tagFilter === '__all__' ? null : tagFilter,
    });
    const byId = new Map(terminal.profiles.map((p) => [p.id, p]));
    const ordered = groups
      .flatMap((g) => g.profileIds)
      .map((id) => byId.get(id))
      .filter((p): p is TerminalProfile => !!p);
    if (draft && !ordered.some((p) => p.id === draft.id)) {
      return [draft, ...ordered];
    }
    return ordered;
  }, [terminal.profiles, storeRecentIds, query, tagFilter]);

  // Derive the effective selection: prefer explicit user selection, fall back to default profile then first.
  // Computing this from props (rather than syncing via useEffect) avoids cascading renders.
  const effectiveSelectedId = useMemo<string | null>(() => {
    if (selectedId && isDraftId(selectedId)) return selectedId;
    if (selectedId && terminal.profiles.some((p) => p.id === selectedId)) return selectedId;
    return terminal.profiles.find((p) => p.isDefault)?.id ?? terminal.profiles[0]?.id ?? null;
  }, [selectedId, terminal.profiles]);

  const selectedProfile = useMemo<TerminalProfile | null>(() => {
    if (effectiveSelectedId && isDraftId(effectiveSelectedId)) {
      return draftProfile;
    }
    if (!effectiveSelectedId) return null;
    return terminal.profiles.find((p) => p.id === effectiveSelectedId) ?? null;
  }, [effectiveSelectedId, draftProfile, terminal.profiles]);

  const handleSelect = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const handleCreateNew = useCallback(() => {
    const draft = createDraftProfile(terminal.shells);
    setDraftProfile(draft);
    setSelectedId(draft.id);
  }, [terminal.shells]);

  const handleSave = useCallback(async (next: TerminalProfile) => {
    const wasDraft = isDraftId(effectiveSelectedId);
    if (wasDraft) {
      const payload: TerminalProfile = { ...next, id: '' };
      const newId = (await terminal.createProfile(payload)) ?? null;
      setDraftProfile(null);
      setSelectedId(newId ?? terminal.profiles[0]?.id ?? null);
    } else {
      await terminal.updateProfile(next);
      setSelectedId(next.id);
    }
  }, [effectiveSelectedId, terminal]);

  const handleDelete = useCallback((id: string) => {
    if (isDraftId(id)) {
      setDraftProfile(null);
      setSelectedId(terminal.profiles[0]?.id ?? null);
      return;
    }
    terminal.deleteProfile(id);
    setSelectedId((prev) => (prev === id ? null : prev));
  }, [terminal]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('terminal.sectionProfiles')}</h2>
        <p className="text-sm text-muted-foreground">{t('terminal.sectionProfilesDesc')}</p>
      </div>

      <ResizablePanelGroup
        direction="horizontal"
        className="min-h-[600px] rounded-lg border"
      >
        <ResizablePanel defaultSize={36} minSize={24} maxSize={56} className="overflow-hidden">
          <div className="flex h-full flex-col overflow-hidden p-3">
            <div className="mb-2 flex items-center gap-2">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('terminal.searchProfiles')}
                className="h-8 text-xs"
              />
              {allTags.length > 0 && (
                <Select value={tagFilter} onValueChange={setTagFilter}>
                  <SelectTrigger className="h-8 w-[130px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">{t('terminal.filterAllTags')}</SelectItem>
                    {allTags.map((tag) => (
                      <SelectItem key={tag} value={tag}>
                        {tag}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
            <TerminalProfileList
              profiles={orderedProfiles}
              onLaunch={terminal.launchProfileExternal}
              onRunOnce={terminal.launchProfile}
              onEdit={onEdit}
              onDelete={handleDelete}
              onSetDefault={terminal.setDefaultProfile}
              onCreateNew={handleCreateNew}
              onDuplicate={terminal.duplicateProfile}
              onExportAll={onExportAll}
              onImport={terminal.importProfiles}
              onFromTemplate={onFromTemplate}
              onSaveAsTemplate={onSaveAsTemplate}
              launchingProfileId={terminal.launchingProfileId}
              lastLaunchResult={terminal.lastLaunchResult}
              onClearLaunchResult={terminal.clearLaunchResult}
              selectedId={effectiveSelectedId}
              onSelect={handleSelect}
              compact
              hideGlobalLaunchResult
              lastLaunchAtById={lastLaunchAtById}
            />
            </div>
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={64} minSize={44} className="overflow-hidden">
          <TerminalProfileDetail
            profile={selectedProfile}
            shells={terminal.shells}
            hosts={terminal.hosts}
            launchingProfileId={terminal.launchingProfileId}
            lastLaunchResult={terminal.lastLaunchResult}
            onLaunch={terminal.launchProfileExternal}
            onRunOnce={terminal.launchProfile}
            onSave={handleSave}
            onDelete={handleDelete}
            onDuplicate={terminal.duplicateProfile}
            onSaveAsTemplate={onSaveAsTemplate}
            onOpenInDialog={onEdit}
            onClearLaunchResult={terminal.clearLaunchResult}
            shellEnvVars={terminal.shellEnvVars}
            onFetchShellEnvVars={terminal.fetchShellEnvVars}
            onRevealShellEnvVar={terminal.revealShellEnvVar}
          />
        </ResizablePanel>
      </ResizablePanelGroup>

    </div>
  );
}
