import { fireEvent, render, screen } from '@testing-library/react';
import HtmlEntityConverter from './html-entity-converter';
import { ToolShell } from '@/components/toolbox/tool-shell';
import { useToolboxStore } from '@/lib/stores/toolbox';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: 'en',
  }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/hooks/toolbox/use-toolbox', () => ({
  useToolbox: () => ({ allTools: [] }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({
    copied: false,
    error: null,
    copy: jest.fn(),
    paste: jest.fn().mockResolvedValue(''),
    clearError: jest.fn(),
  }),
}));

describe('HtmlEntityConverter', () => {
  beforeEach(() => {
    useToolboxStore.setState({ pendingToolInput: null, toolPreferences: {} });
  });

  it('encodes HTML entities from text input', () => {
    render(<HtmlEntityConverter />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: '<div>' },
    });

    expect(screen.getByDisplayValue('&lt;div&gt;')).toBeInTheDocument();
  });

  it('shows guardrail feedback for oversized input', () => {
    render(<HtmlEntityConverter />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'a'.repeat(TOOLBOX_LIMITS.converterChars + 1) },
    });

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });

  it('injects forwarded input through the tool shell and converts it live', () => {
    useToolboxStore.setState({
      pendingToolInput: {
        targetToolId: 'builtin:html-entity-converter',
        payload: '<b>',
        sourceToolId: null,
        ts: 1,
      },
    });

    render(
      <ToolShell tool={{ id: 'builtin:html-entity-converter' }}>
        <HtmlEntityConverter />
      </ToolShell>,
    );

    expect(screen.getAllByRole('textbox')[0]).toHaveValue('<b>');
    expect(screen.getByDisplayValue('&lt;b&gt;')).toBeInTheDocument();
  });
});
