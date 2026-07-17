import { fireEvent, render, screen } from '@testing-library/react';
import UrlEncoder from './url-encoder';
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

describe('UrlEncoder', () => {
  beforeEach(() => {
    useToolboxStore.setState({ pendingToolInput: null, toolPreferences: {} });
  });

  it('encodes text into URL-safe output', () => {
    render(<UrlEncoder />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'Hello World' },
    });

    expect(screen.getByDisplayValue('Hello%20World')).toBeInTheDocument();
  });

  it('shows guardrail feedback for oversized input', () => {
    render(<UrlEncoder />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'a'.repeat(TOOLBOX_LIMITS.converterChars + 1) },
    });

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });

  it('injects forwarded input through the tool shell and encodes it live', () => {
    useToolboxStore.setState({
      pendingToolInput: {
        targetToolId: 'builtin:url-encoder',
        payload: 'hello world',
        sourceToolId: null,
        ts: 1,
      },
    });

    render(
      <ToolShell tool={{ id: 'builtin:url-encoder' }}>
        <UrlEncoder />
      </ToolShell>,
    );

    expect(screen.getAllByRole('textbox')[0]).toHaveValue('hello world');
    expect(screen.getByDisplayValue('hello%20world')).toBeInTheDocument();
  });
});
