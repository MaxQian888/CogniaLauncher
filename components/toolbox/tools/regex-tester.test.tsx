import { fireEvent, render, screen } from '@testing-library/react';
import RegexTester from './regex-tester';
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

describe('RegexTester', () => {
  it('finds matches for a valid pattern and test text', () => {
    render(<RegexTester />);

    fireEvent.change(screen.getByPlaceholderText('[a-z]+'), {
      target: { value: 'hello' },
    });
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.regexTester.testTextPlaceholder'), {
      target: { value: 'hello world' },
    });

    expect(screen.getByText('#1')).toBeInTheDocument();
  });

  it('shows guardrail feedback for oversized payloads', () => {
    render(<RegexTester />);

    fireEvent.change(screen.getByPlaceholderText('[a-z]+'), {
      target: { value: 'hello' },
    });
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.regexTester.testTextPlaceholder'), {
      target: { value: 'a'.repeat(TOOLBOX_LIMITS.regexChars + 1) },
    });

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });

  it('injects forwarded input into the test text via ToolShell', () => {
    useToolboxStore.setState({
      pendingToolInput: {
        targetToolId: 'builtin:regex-tester',
        payload: 'hello world',
        sourceToolId: null,
        ts: 1,
      },
    });

    render(
      <ToolShell tool={{ id: 'builtin:regex-tester' }}>
        <RegexTester />
      </ToolShell>,
    );

    expect(
      screen.getByPlaceholderText('toolbox.tools.regexTester.testTextPlaceholder'),
    ).toHaveValue('hello world');
  });
});
