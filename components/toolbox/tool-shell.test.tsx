import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { ToolShell } from './tool-shell';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { useToolboxStore } from '@/lib/stores/toolbox';
import { useToolHistoryStore } from '@/lib/stores/toolbox-history';

const mockPush = jest.fn();

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key, locale: 'en' }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const defaultMockTools = [
  { id: 'builtin:json-formatter', name: 'JSON Formatter', acceptedDataTypes: ['json'] },
];
let mockAllTools: Array<{ id: string; name: string; acceptedDataTypes: string[] }> =
  defaultMockTools;

jest.mock('@/hooks/toolbox/use-toolbox', () => ({
  useToolbox: () => ({
    allTools: mockAllTools,
  }),
}));

function Child() {
  const [value, setValue] = useState('initial');
  useToolIO({ onInject: setValue, getOutput: () => value });
  return <div data-testid="child-value">{value}</div>;
}

describe('ToolShell', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockAllTools = defaultMockTools;
    useToolboxStore.setState({ pendingToolInput: null });
    useToolHistoryStore.setState({ byTool: {} });
  });

  it('injects the sample input when "Load example" is clicked', () => {
    render(
      <ToolShell tool={{ id: 'builtin:x', sampleInput: 'SAMPLE', producesDataType: 'json' }}>
        <Child />
      </ToolShell>,
    );
    expect(screen.getByTestId('child-value')).toHaveTextContent('initial');
    fireEvent.click(screen.getByTestId('tool-shell-load-example'));
    expect(screen.getByTestId('child-value')).toHaveTextContent('SAMPLE');
  });

  it('injects a pending forwarded payload on mount', () => {
    act(() => {
      useToolboxStore.setState({
        pendingToolInput: {
          targetToolId: 'builtin:x',
          payload: 'INJECTED',
          sourceToolId: null,
          ts: 1,
        },
      });
    });
    render(
      <ToolShell tool={{ id: 'builtin:x' }}>
        <Child />
      </ToolShell>,
    );
    expect(screen.getByTestId('child-value')).toHaveTextContent('INJECTED');
    // consumed once → cleared
    expect(useToolboxStore.getState().pendingToolInput).toBeNull();
  });

  it('ignores a pending payload addressed to a different tool', () => {
    act(() => {
      useToolboxStore.setState({
        pendingToolInput: {
          targetToolId: 'builtin:other',
          payload: 'NOPE',
          sourceToolId: null,
          ts: 1,
        },
      });
    });
    render(
      <ToolShell tool={{ id: 'builtin:x' }}>
        <Child />
      </ToolShell>,
    );
    expect(screen.getByTestId('child-value')).toHaveTextContent('initial');
    expect(useToolboxStore.getState().pendingToolInput).not.toBeNull();
  });

  it('shows the send-to control when output and compatible targets exist', () => {
    render(
      <ToolShell tool={{ id: 'builtin:x', producesDataType: 'json' }}>
        <Child />
      </ToolShell>,
    );
    expect(screen.getByTestId('tool-shell-send-to')).toBeInTheDocument();
  });

  it('hides the send-to control when no target accepts the produced type', () => {
    render(
      <ToolShell tool={{ id: 'builtin:x', producesDataType: 'color' }}>
        <Child />
      </ToolShell>,
    );
    expect(screen.queryByTestId('tool-shell-send-to')).toBeNull();
  });

  it('surfaces history with a count when entries exist', () => {
    act(() => {
      useToolHistoryStore.setState({
        byTool: {
          'builtin:x': [{ id: 'e1', toolId: 'builtin:x', ts: 1, output: 'o', summary: 'sum' }],
        },
      });
    });
    render(
      <ToolShell tool={{ id: 'builtin:x' }}>
        <Child />
      </ToolShell>,
    );
    expect(screen.getByTestId('tool-shell-history')).toHaveTextContent('1');
  });

  it('omits history chrome for sensitive-output tools', () => {
    render(
      <ToolShell tool={{ id: 'builtin:x', sensitiveOutput: true }}>
        <Child />
      </ToolShell>,
    );
    expect(screen.queryByTestId('tool-shell-history')).toBeNull();
  });

  it('captures the final output to history on unmount', () => {
    const { unmount } = render(
      <ToolShell tool={{ id: 'builtin:x' }}>
        <Child />
      </ToolShell>,
    );
    unmount();

    const entries = useToolHistoryStore.getState().byTool['builtin:x'];
    expect(entries).toHaveLength(1);
    expect(entries[0].output).toBe('initial');
    expect(entries[0].summary).toBe('initial');
  });

  it('skips history capture for sensitive-output tools', () => {
    const { unmount } = render(
      <ToolShell tool={{ id: 'builtin:x', sensitiveOutput: true }}>
        <Child />
      </ToolShell>,
    );
    unmount();

    expect(useToolHistoryStore.getState().byTool['builtin:x']).toBeUndefined();
  });

  it('does not record consecutive duplicate outputs', () => {
    const first = render(
      <ToolShell tool={{ id: 'builtin:x' }}>
        <Child />
      </ToolShell>,
    );
    first.unmount();
    const second = render(
      <ToolShell tool={{ id: 'builtin:x' }}>
        <Child />
      </ToolShell>,
    );
    second.unmount();

    expect(useToolHistoryStore.getState().byTool['builtin:x']).toHaveLength(1);
  });

  it('pins suggestedNext targets first in the send-to menu', () => {
    mockAllTools = [
      { id: 'builtin:json-formatter', name: 'JSON Formatter', acceptedDataTypes: ['json'] },
      { id: 'builtin:json-to-typescript', name: 'JSON to TypeScript', acceptedDataTypes: ['json'] },
    ];
    render(
      <ToolShell
        tool={{
          id: 'builtin:x',
          producesDataType: 'json',
          suggestedNext: ['json-to-typescript'],
        }}
      >
        <Child />
      </ToolShell>,
    );

    const trigger = screen.getByTestId('tool-shell-send-to');
    fireEvent.keyDown(trigger, { key: 'Enter' });

    const items = screen.getAllByRole('menuitem');
    // Registry order would put JSON Formatter first; the declared suggestion wins.
    expect(items[0]).toHaveTextContent('JSON to TypeScript');
    expect(items[1]).toHaveTextContent('JSON Formatter');
  });
});
