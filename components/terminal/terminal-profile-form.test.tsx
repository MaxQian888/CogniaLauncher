import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  TerminalProfileForm,
  createEmptyProfileFormValue,
  extractWslDistroFromArgs,
  formValueToProfile,
  injectWslDistroIntoArgs,
  isProfileFormValid,
  isWslShell,
  profileToFormValue,
  type TerminalProfileFormValue,
} from './terminal-profile-form';
import type { ShellInfo, TerminalProfile } from '@/types/tauri';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/components/downloads/destination-picker', () => ({
  DestinationPicker: ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
    <label>
      {label}
      <input
        data-testid="destination-picker"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  ),
}));

const shellBash: ShellInfo = {
  id: 'bash',
  name: 'Bash',
  shellType: 'bash',
  version: '5.2',
  executablePath: '/usr/bin/bash',
  configFiles: [],
  isDefault: true,
};

const shellWsl: ShellInfo = {
  id: 'wsl',
  name: 'WSL',
  shellType: 'bash',
  version: null,
  executablePath: 'C:\\Windows\\System32\\wsl.exe',
  configFiles: [],
  isDefault: false,
};

function Harness({ initial }: { initial: TerminalProfileFormValue }) {
  const [value, setValue] = useState<TerminalProfileFormValue>(initial);
  return (
    <TerminalProfileForm
      value={value}
      onChange={setValue}
      shells={[shellBash, shellWsl]}
      wslDistros={[{ name: 'Ubuntu', isDefault: true }, { name: 'Debian' }]}
    />
  );
}

describe('TerminalProfileForm', () => {
  it('renders all core fields', () => {
    render(<Harness initial={{ ...createEmptyProfileFormValue(), shellId: 'bash' }} />);
    expect(screen.getByLabelText('terminal.profileName')).toBeInTheDocument();
    expect(screen.getByLabelText('terminal.shell')).toBeInTheDocument();
    expect(screen.getByLabelText('terminal.shellArgs')).toBeInTheDocument();
    expect(screen.getByLabelText('terminal.startupCommand')).toBeInTheDocument();
    expect(screen.getByLabelText('terminal.envType')).toBeInTheDocument();
    expect(screen.getByLabelText('terminal.envVersion')).toBeInTheDocument();
  });

  it('does not show WSL distro selector for non-wsl shell', () => {
    render(<Harness initial={{ ...createEmptyProfileFormValue(), shellId: 'bash' }} />);
    expect(screen.queryByLabelText('terminal.wslDistro')).not.toBeInTheDocument();
  });

  it('shows WSL distro selector when selected shell is wsl', () => {
    render(<Harness initial={{ ...createEmptyProfileFormValue(), shellId: 'wsl' }} />);
    expect(screen.getByLabelText('terminal.wslDistro')).toBeInTheDocument();
  });

  it('updates name through onChange', async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ ...createEmptyProfileFormValue(), shellId: 'bash' }} />);
    const nameInput = screen.getByLabelText('terminal.profileName');
    await user.type(nameInput, 'My Profile');
    expect((nameInput as HTMLInputElement).value).toBe('My Profile');
  });

  it('renders envVarsHeaderSlot when provided', () => {
    render(
      <TerminalProfileForm
        value={{ ...createEmptyProfileFormValue(), shellId: 'bash' }}
        onChange={() => {}}
        shells={[shellBash]}
        envVarsHeaderSlot={<button type="button">SLOT_BUTTON</button>}
      />,
    );
    expect(screen.getByText('SLOT_BUTTON')).toBeInTheDocument();
  });
});

describe('profileToFormValue / formValueToProfile round-trip', () => {
  const base: TerminalProfile = {
    id: 'p1',
    name: 'Test',
    shellId: 'bash',
    args: ['-l', '--login'],
    envVars: { FOO: 'bar' },
    cwd: '/tmp',
    startupCommand: 'echo hi',
    envType: 'node',
    envVersion: '20',
    color: '#22c55e',
    isDefault: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
  };

  it('round-trips identical profile through form value', () => {
    const value = profileToFormValue(base);
    const restored = formValueToProfile(value, base);
    expect(restored.name).toBe(base.name);
    expect(restored.shellId).toBe(base.shellId);
    expect(restored.args).toEqual(base.args);
    expect(restored.envVars).toEqual(base.envVars);
    expect(restored.cwd).toBe(base.cwd);
    expect(restored.startupCommand).toBe(base.startupCommand);
    expect(restored.envType).toBe(base.envType);
    expect(restored.envVersion).toBe(base.envVersion);
    expect(restored.color).toBe(base.color);
    expect(restored.isDefault).toBe(base.isDefault);
    expect(restored.createdAt).toBe(base.createdAt);
    expect(restored.updatedAt).toBe(base.updatedAt);
  });

  it('produces an empty profile for null source', () => {
    const value = profileToFormValue(null, 'bash');
    expect(value.name).toBe('');
    expect(value.shellId).toBe('bash');
    expect(value.envVars).toEqual([]);
  });
});

describe('isProfileFormValid', () => {
  it('returns false when name is empty', () => {
    const v = { ...createEmptyProfileFormValue(), shellId: 'bash' };
    expect(isProfileFormValid(v, [shellBash])).toBe(false);
  });
  it('returns false when shellId is empty', () => {
    const v = { ...createEmptyProfileFormValue(), name: 'X' };
    expect(isProfileFormValid(v, [shellBash])).toBe(false);
  });
  it('returns false when shells list is empty', () => {
    const v = { ...createEmptyProfileFormValue(), name: 'X', shellId: 'bash' };
    expect(isProfileFormValid(v, [])).toBe(false);
  });
  it('returns true when all fields present', () => {
    const v = { ...createEmptyProfileFormValue(), name: 'X', shellId: 'bash' };
    expect(isProfileFormValid(v, [shellBash])).toBe(true);
  });
});

describe('WSL helpers', () => {
  it('extracts distro from `-d` flag', () => {
    expect(extractWslDistroFromArgs('-d Ubuntu --cd ~')).toEqual({
      distro: 'Ubuntu',
      cleanedArgs: '--cd ~',
    });
  });

  it('extracts distro from `--distribution` long flag', () => {
    expect(extractWslDistroFromArgs('--distribution Debian')).toEqual({
      distro: 'Debian',
      cleanedArgs: '',
    });
  });

  it('returns null distro when not present', () => {
    expect(extractWslDistroFromArgs('-l --cd ~')).toEqual({
      distro: null,
      cleanedArgs: '-l --cd ~',
    });
  });

  it('injects distro at the front and strips prior occurrence', () => {
    expect(injectWslDistroIntoArgs('-d OldDistro --cd ~', 'NewDistro')).toBe('-d NewDistro --cd ~');
  });

  it('clears distro when null is passed', () => {
    expect(injectWslDistroIntoArgs('-d Ubuntu --cd ~', null)).toBe('--cd ~');
  });

  it('detects wsl shell by executable path', () => {
    expect(isWslShell(shellWsl)).toBe(true);
    expect(isWslShell(shellBash)).toBe(false);
    expect(isWslShell(null)).toBe(false);
  });
});
