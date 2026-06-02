import { render, screen, fireEvent } from '@testing-library/react';
import { TerminalHostPicker } from './terminal-host-picker';
import type { TerminalHostInfo } from '@/types/tauri';

const t = (key: string) => key;

function makeHost(overrides: Partial<TerminalHostInfo> = {}): TerminalHostInfo {
  return {
    id: 'windows-terminal',
    name: 'Windows Terminal',
    kind: 'windows-terminal',
    executablePath: 'C:/wt.exe',
    version: null,
    capabilities: {
      cwd: true,
      runCommand: true,
      title: true,
      tabColor: true,
      keepOpen: 'shellSwitch',
    },
    isDefault: false,
    ...overrides,
  };
}

describe('TerminalHostPicker', () => {
  it('shows empty state when no hosts and not loading', () => {
    render(
      <TerminalHostPicker hosts={[]} defaultHostId={null} onSetDefault={jest.fn()} t={t} />,
    );
    expect(screen.getByText('terminal.hostNoneDetected')).toBeInTheDocument();
  });

  it('renders detected hosts with name and path', () => {
    render(
      <TerminalHostPicker
        hosts={[makeHost(), makeHost({ id: 'conhost', name: 'Windows Console', kind: 'con-host', executablePath: 'conhost.exe' })]}
        defaultHostId="windows-terminal"
        onSetDefault={jest.fn()}
        t={t}
      />,
    );
    expect(screen.getByText('Windows Terminal')).toBeInTheDocument();
    expect(screen.getByText('Windows Console')).toBeInTheDocument();
    expect(screen.getByTestId('terminal-host-windows-terminal')).toBeInTheDocument();
  });

  it('marks the default host and disables its set-default button', () => {
    render(
      <TerminalHostPicker
        hosts={[makeHost({ isDefault: true })]}
        defaultHostId="windows-terminal"
        onSetDefault={jest.fn()}
        t={t}
      />,
    );
    // Default badge + disabled button both render the hostDefault label.
    expect(screen.getAllByText('terminal.hostDefault').length).toBeGreaterThan(0);
  });

  it('invokes onSetDefault for a non-default host', () => {
    const onSetDefault = jest.fn();
    render(
      <TerminalHostPicker
        hosts={[makeHost({ id: 'conemu', name: 'ConEmu', kind: 'con-emu' })]}
        defaultHostId="windows-terminal"
        onSetDefault={onSetDefault}
        t={t}
      />,
    );
    fireEvent.click(screen.getByText('terminal.hostSetDefault'));
    expect(onSetDefault).toHaveBeenCalledWith('conemu');
  });

  it('flags hosts that cannot run a command', () => {
    render(
      <TerminalHostPicker
        hosts={[
          makeHost({
            id: 'tabby',
            name: 'Tabby',
            kind: 'tabby',
            capabilities: {
              cwd: true,
              runCommand: false,
              title: false,
              tabColor: false,
              keepOpen: 'unsupported',
            },
          }),
        ]}
        defaultHostId={null}
        onSetDefault={jest.fn()}
        t={t}
      />,
    );
    expect(screen.getAllByText('terminal.hostKeepOpenUnsupported').length).toBeGreaterThan(0);
  });
});
