import { act, renderHook } from '@testing-library/react';
import { useTerminalStore } from '@/lib/stores/terminal';

jest.mock('@/lib/platform', () => ({ isTauri: () => false }));
jest.mock('@/lib/tauri', () => ({
  terminalListProfiles: jest.fn(),
  terminalDetectShells: jest.fn(),
  terminalGetDefaultProfile: jest.fn(),
}));

const defaultState = {
  profiles: [],
  shells: [],
  defaultProfileId: null,
  recentlyLaunchedIds: [],
  loading: false,
  error: null,
};

const makeProfile = (id: string, isDefault = false) => ({
  id,
  name: `Profile ${id}`,
  shellPath: '/bin/sh',
  args: [],
  env: {},
  isDefault,
  startupDirectory: null,
  fontSize: 14,
  fontFamily: 'monospace',
  theme: 'dark',
});

describe('useTerminalStore', () => {
  beforeEach(() => {
    useTerminalStore.setState(defaultState);
  });

  it('has correct default state', () => {
    const { result } = renderHook(() => useTerminalStore());
    expect(result.current.profiles).toEqual([]);
    expect(result.current.shells).toEqual([]);
    expect(result.current.defaultProfileId).toBeNull();
    expect(result.current.recentlyLaunchedIds).toEqual([]);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  describe('hydrate (non-Tauri)', () => {
    it('sets loading to false in non-Tauri mode', async () => {
      const { result } = renderHook(() => useTerminalStore());
      await act(async () => {
        await result.current.hydrate();
      });
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBeNull();
    });
  });

  describe('setProfiles', () => {
    it('sets profiles and resolves default from isDefault flag', () => {
      const { result } = renderHook(() => useTerminalStore());
      const profiles = [makeProfile('a'), makeProfile('b', true)];
      act(() => {
        result.current.setProfiles(profiles);
      });
      expect(result.current.defaultProfileId).toBe('b');
      expect(result.current.profiles).toHaveLength(2);
    });

    it('preserves existing defaultProfileId if profile still exists', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ defaultProfileId: 'a' });
      act(() => {
        result.current.setProfiles([makeProfile('a'), makeProfile('b')]);
      });
      expect(result.current.defaultProfileId).toBe('a');
    });

    it('falls back to isDefault when current defaultProfileId disappears', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ defaultProfileId: 'gone' });
      act(() => {
        result.current.setProfiles([makeProfile('a', true), makeProfile('b')]);
      });
      expect(result.current.defaultProfileId).toBe('a');
    });
  });

  describe('setShells', () => {
    it('replaces shells list', () => {
      const { result } = renderHook(() => useTerminalStore());
      const shells = [{ id: 'bash', name: 'Bash', path: '/bin/bash', version: '5.0' }];
      act(() => {
        result.current.setShells(shells);
      });
      expect(result.current.shells).toEqual(shells);
    });
  });

  describe('setDefaultProfileId', () => {
    it('updates defaultProfileId and syncs isDefault on profiles', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ profiles: [makeProfile('a'), makeProfile('b')] });
      act(() => {
        result.current.setDefaultProfileId('b');
      });
      expect(result.current.defaultProfileId).toBe('b');
      expect(result.current.profiles.find((p) => p.id === 'b')?.isDefault).toBe(true);
      expect(result.current.profiles.find((p) => p.id === 'a')?.isDefault).toBe(false);
    });

    it('accepts null to clear default', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ defaultProfileId: 'a', profiles: [makeProfile('a', true)] });
      act(() => {
        result.current.setDefaultProfileId(null);
      });
      expect(result.current.defaultProfileId).toBeNull();
    });
  });

  describe('upsertProfile', () => {
    it('prepends new profile when id does not exist', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ profiles: [makeProfile('existing')] });
      act(() => {
        result.current.upsertProfile(makeProfile('new'));
      });
      expect(result.current.profiles[0].id).toBe('new');
      expect(result.current.profiles).toHaveLength(2);
    });

    it('updates profile in-place when id already exists', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ profiles: [makeProfile('a')] });
      act(() => {
        result.current.upsertProfile({ ...makeProfile('a'), name: 'Updated' });
      });
      expect(result.current.profiles).toHaveLength(1);
      expect(result.current.profiles[0].name).toBe('Updated');
    });

    it('promotes defaultProfileId when isDefault is set', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ profiles: [makeProfile('a'), makeProfile('b')] });
      act(() => {
        result.current.upsertProfile(makeProfile('b', true));
      });
      expect(result.current.defaultProfileId).toBe('b');
    });
  });

  describe('removeProfile', () => {
    it('removes profile by id', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ profiles: [makeProfile('a'), makeProfile('b')] });
      act(() => {
        result.current.removeProfile('a');
      });
      expect(result.current.profiles.map((p) => p.id)).toEqual(['b']);
    });

    it('clears defaultProfileId when default profile is removed', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({
        profiles: [makeProfile('a', true), makeProfile('b')],
        defaultProfileId: 'a',
      });
      act(() => {
        result.current.removeProfile('a');
      });
      expect(result.current.defaultProfileId).toBe('b');
    });

    it('removes profile from recentlyLaunchedIds', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({
        profiles: [makeProfile('a'), makeProfile('b')],
        recentlyLaunchedIds: ['a', 'b'],
      });
      act(() => {
        result.current.removeProfile('a');
      });
      expect(result.current.recentlyLaunchedIds).toEqual(['b']);
    });
  });

  describe('markProfileLaunched', () => {
    it('prepends profileId to recentlyLaunchedIds', () => {
      const { result } = renderHook(() => useTerminalStore());
      act(() => {
        result.current.markProfileLaunched('a');
      });
      expect(result.current.recentlyLaunchedIds[0]).toBe('a');
    });

    it('moves duplicate to front', () => {
      const { result } = renderHook(() => useTerminalStore());
      act(() => {
        result.current.markProfileLaunched('a');
        result.current.markProfileLaunched('b');
        result.current.markProfileLaunched('a');
      });
      expect(result.current.recentlyLaunchedIds).toEqual(['a', 'b']);
    });

    it('limits to 3 recent entries', () => {
      const { result } = renderHook(() => useTerminalStore());
      act(() => {
        result.current.markProfileLaunched('a');
        result.current.markProfileLaunched('b');
        result.current.markProfileLaunched('c');
        result.current.markProfileLaunched('d');
      });
      expect(result.current.recentlyLaunchedIds).toHaveLength(3);
      expect(result.current.recentlyLaunchedIds[0]).toBe('d');
    });

    it('records ISO launch timestamp in lastLaunchAtById', () => {
      const { result } = renderHook(() => useTerminalStore());
      act(() => {
        result.current.markProfileLaunched('a');
      });
      const ts = result.current.lastLaunchAtById['a'];
      expect(typeof ts).toBe('string');
      expect(Number.isNaN(Date.parse(ts))).toBe(false);
    });

    it('updates lastLaunchAtById on each launch', async () => {
      const { result } = renderHook(() => useTerminalStore());
      act(() => {
        result.current.markProfileLaunched('a');
      });
      const first = result.current.lastLaunchAtById['a'];
      // Wait a millisecond so the next timestamp differs.
      await new Promise((resolve) => setTimeout(resolve, 5));
      act(() => {
        result.current.markProfileLaunched('a');
      });
      expect(result.current.lastLaunchAtById['a']).not.toBe(first);
    });
  });

  describe('lastLaunchAtById cleanup', () => {
    it('clears lastLaunchAtById entry when profile is removed', () => {
      const { result } = renderHook(() => useTerminalStore());
      useTerminalStore.setState({ profiles: [makeProfile('a'), makeProfile('b')] });
      act(() => {
        result.current.markProfileLaunched('a');
        result.current.markProfileLaunched('b');
      });
      expect(result.current.lastLaunchAtById['a']).toBeDefined();
      act(() => {
        result.current.removeProfile('a');
      });
      expect(result.current.lastLaunchAtById['a']).toBeUndefined();
      expect(result.current.lastLaunchAtById['b']).toBeDefined();
    });
  });
});
