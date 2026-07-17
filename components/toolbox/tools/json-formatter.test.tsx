import { fireEvent, render, screen } from '@testing-library/react';
import JsonFormatter from './json-formatter';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { downloadTextFile } from '@/lib/toolbox/download';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (key === 'toolbox.tools.jsonFormatter.errorLocation') {
        return `Line ${params?.line}, Column ${params?.column}`;
      }
      return key;
    },
  }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({
    copied: false,
    error: null,
    copy: jest.fn(),
    paste: jest.fn().mockResolvedValue(''),
    clearError: jest.fn(),
  }),
  useKeyedCopyFeedback: () => ({
    copy: jest.fn(),
    copiedKey: null,
    isCopied: () => false,
    error: null,
    clearError: jest.fn(),
  }),
}));

jest.mock('@/lib/toolbox/download', () => ({
  downloadTextFile: jest.fn().mockResolvedValue('file.json'),
}));

describe('JsonFormatter', () => {
  it('shows parse errors for invalid json', () => {
    render(<JsonFormatter />);

    fireEvent.change(screen.getByPlaceholderText('{"key": "value"}'), {
      target: { value: '{' },
    });
    fireEvent.click(screen.getByText('toolbox.tools.jsonFormatter.format'));

    expect(screen.getByText(/Line 1, Column 2/)).toBeInTheDocument();
  });

  it('shows guardrail error for oversized input', () => {
    render(<JsonFormatter />);
    fireEvent.change(screen.getByPlaceholderText('{"key": "value"}'), {
      target: { value: 'a'.repeat(TOOLBOX_LIMITS.jsonChars + 1) },
    });
    fireEvent.click(screen.getByText('toolbox.tools.jsonFormatter.format'));

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });

  it('downloads the formatted output as formatted.json', () => {
    render(<JsonFormatter />);
    fireEvent.change(screen.getByPlaceholderText('{"key": "value"}'), {
      target: { value: '{"key":"value"}' },
    });
    fireEvent.click(screen.getByText('toolbox.tools.jsonFormatter.format'));
    fireEvent.click(screen.getByText('toolbox.actions.download'));

    expect(downloadTextFile).toHaveBeenCalledWith(
      expect.stringContaining('"key"'),
      'formatted.json',
      expect.objectContaining({ mimeType: 'application/json' }),
    );
  });
});
