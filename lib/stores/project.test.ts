import { useProjectStore } from './project';
import type { TrackedProject, ProjectTrustInfo } from '@/types/projects';
import type {
  HookInstallStatus,
  ManifestCheckReport,
  ManifestDocument,
} from '@/lib/tauri';

function makeProject(path: string, name: string): TrackedProject {
  return {
    path,
    name,
    detected: [],
    activeProfile: null,
    lastAppliedLockHash: null,
    hasManifest: false,
    addedAt: '2026-06-08T00:00:00Z',
    lastSeen: '2026-06-08T00:00:00Z',
  };
}

const sampleReport: ManifestCheckReport = {
  entries: [],
  satisfied: 0,
  missing: 0,
  outdated: 0,
  extraneous: 0,
  incompatible: 0,
  drift: false,
};

const sampleManifest: ManifestDocument = {
  manifest_version: 1,
  project: {},
  environments: {},
  packages: [],
};

const sampleTrust: ProjectTrustInfo = {
  status: 'needs_confirm',
  prompt: {
    manifestPath: 'D:/a/cognia.toml',
    securityHash: 'abc',
    reason: 'needs_confirm',
    commands: [],
    envKeys: ['FOO'],
    dotenvFiles: [],
    pathAdditions: [],
  },
};

const initialState = useProjectStore.getState();

describe('useProjectStore', () => {
  beforeEach(() => {
    useProjectStore.setState({
      ...initialState,
      trackedProjects: [],
      activeProjectPath: null,
      shellIntegrationDismissed: false,
      driftByPath: {},
      manifestByPath: {},
      trustByPath: {},
      shellStatus: null,
      loading: false,
      refreshingPaths: {},
      error: null,
    });
  });

  it('sets tracked projects', () => {
    const projects = [makeProject('D:/a', 'a')];
    useProjectStore.getState().setTrackedProjects(projects);
    expect(useProjectStore.getState().trackedProjects).toEqual(projects);
  });

  it('upserts a new project and updates an existing one', () => {
    const store = useProjectStore.getState();
    store.upsertProject(makeProject('D:/a', 'a'));
    expect(useProjectStore.getState().trackedProjects).toHaveLength(1);

    store.upsertProject({ ...makeProject('D:/a', 'renamed'), hasManifest: true });
    const projects = useProjectStore.getState().trackedProjects;
    expect(projects).toHaveLength(1);
    expect(projects[0].name).toBe('renamed');
    expect(projects[0].hasManifest).toBe(true);
  });

  it('removes a project and cleans up ephemeral state', () => {
    const store = useProjectStore.getState();
    store.upsertProject(makeProject('D:/a', 'a'));
    store.setDrift('D:/a', sampleReport);
    store.setManifest('D:/a', sampleManifest);
    store.setTrust('D:/a', sampleTrust);
    store.setRefreshing('D:/a', true);
    store.setActiveProjectPath('D:/a');

    store.removeProject('D:/a');

    const state = useProjectStore.getState();
    expect(state.trackedProjects).toHaveLength(0);
    expect(state.driftByPath['D:/a']).toBeUndefined();
    expect(state.manifestByPath['D:/a']).toBeUndefined();
    expect(state.trustByPath['D:/a']).toBeUndefined();
    expect(state.refreshingPaths['D:/a']).toBeUndefined();
    expect(state.activeProjectPath).toBeNull();
  });

  it('stores and overwrites trust info per path', () => {
    const store = useProjectStore.getState();
    store.setTrust('D:/a', sampleTrust);
    expect(useProjectStore.getState().trustByPath['D:/a']).toEqual(sampleTrust);

    const trusted: ProjectTrustInfo = { status: 'trusted', prompt: null };
    store.setTrust('D:/a', trusted);
    expect(useProjectStore.getState().trustByPath['D:/a'].status).toBe('trusted');
  });

  it('keeps active path when removing a different project', () => {
    const store = useProjectStore.getState();
    store.upsertProject(makeProject('D:/a', 'a'));
    store.upsertProject(makeProject('D:/b', 'b'));
    store.setActiveProjectPath('D:/b');

    store.removeProject('D:/a');
    expect(useProjectStore.getState().activeProjectPath).toBe('D:/b');
  });

  it('sets and clears the active project path', () => {
    useProjectStore.getState().setActiveProjectPath('D:/x');
    expect(useProjectStore.getState().activeProjectPath).toBe('D:/x');
    useProjectStore.getState().setActiveProjectPath(null);
    expect(useProjectStore.getState().activeProjectPath).toBeNull();
  });

  it('stores drift reports and manifest documents per path', () => {
    const store = useProjectStore.getState();
    store.setDrift('D:/a', sampleReport);
    store.setManifest('D:/a', sampleManifest);
    expect(useProjectStore.getState().driftByPath['D:/a']).toEqual(sampleReport);
    expect(useProjectStore.getState().manifestByPath['D:/a']).toEqual(
      sampleManifest,
    );
  });

  it('tracks shell status and dismissal', () => {
    const status: HookInstallStatus[] = [
      {
        shell: 'bash',
        configPath: '/home/.bashrc',
        installed: false,
        supported: true,
        note: null,
      },
    ];
    useProjectStore.getState().setShellStatus(status);
    expect(useProjectStore.getState().shellStatus).toEqual(status);

    useProjectStore.getState().setShellIntegrationDismissed(true);
    expect(useProjectStore.getState().shellIntegrationDismissed).toBe(true);
  });

  it('toggles loading and refreshing and error flags', () => {
    const store = useProjectStore.getState();
    store.setLoading(true);
    expect(useProjectStore.getState().loading).toBe(true);

    store.setRefreshing('D:/a', true);
    expect(useProjectStore.getState().refreshingPaths['D:/a']).toBe(true);
    store.setRefreshing('D:/a', false);
    expect(useProjectStore.getState().refreshingPaths['D:/a']).toBeUndefined();

    store.setError('boom');
    expect(useProjectStore.getState().error).toBe('boom');
  });
});
