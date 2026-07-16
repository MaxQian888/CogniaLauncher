import { fireEvent, render, screen } from '@testing-library/react';
import { TextEncoder, TextDecoder } from 'util';
import Base64Converter from './base64-converter';
import { ToolShell } from '@/components/toolbox/tool-shell';
import { useToolboxStore } from '@/lib/stores/toolbox';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';

// jsdom omits TextEncoder/TextDecoder, which the Base64 encode/decode path needs.
Object.assign(globalThis, { TextEncoder, TextDecoder });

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

describe('Base64Converter', () => {
  beforeEach(() => {
    useToolboxStore.setState({ pendingToolInput: null, toolPreferences: {} });
  });

  it('renders localized encode/decode shell controls', () => {
    render(<Base64Converter />);

    expect(screen.getByText('toolbox.tools.base64Converter.directionEncode')).toBeInTheDocument();
    expect(screen.getAllByText('toolbox.tools.base64Converter.base64Output').length).toBeGreaterThan(0);
  });

  it('shows guardrail feedback for oversized input', () => {
    render(<Base64Converter />);

    fireEvent.change(screen.getAllByRole('textbox')[0], {
      target: { value: 'a'.repeat(TOOLBOX_LIMITS.converterChars + 1) },
    });

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });

  it('injects forwarded input through the tool shell and converts it live', () => {
    useToolboxStore.setState({
      pendingToolInput: {
        targetToolId: 'builtin:base64-converter',
        payload: 'hello',
        sourceToolId: null,
        ts: 1,
      },
    });

    render(
      <ToolShell tool={{ id: 'builtin:base64-converter' }}>
        <Base64Converter />
      </ToolShell>,
    );

    expect(screen.getAllByRole('textbox')[0]).toHaveValue('hello');
    expect(screen.getAllByRole('textbox')[1]).toHaveValue('aGVsbG8=');
  });
});
