import { fireEvent, render, screen } from '@testing-library/react';
import SqlFormatter from './sql-formatter';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { downloadTextFile } from '@/lib/toolbox/download';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

jest.mock('@/lib/toolbox/download', () => ({
  downloadTextFile: jest.fn().mockResolvedValue('file.sql'),
}));

describe('SqlFormatter', () => {
  it('formats a compact SQL query with keyword casing applied', () => {
    render(<SqlFormatter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.sqlFormatter.placeholder'),
      { target: { value: 'select * from users where id = 1' } },
    );

    expect(screen.getByDisplayValue(/SELECT/)).toBeInTheDocument();
  });

  it('shows guardrail feedback for oversized input', () => {
    render(<SqlFormatter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.sqlFormatter.placeholder'),
      { target: { value: 'a'.repeat(TOOLBOX_LIMITS.converterChars + 1) } },
    );

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });

  it('downloads the formatted output as formatted.sql', () => {
    render(<SqlFormatter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.sqlFormatter.placeholder'),
      { target: { value: 'select * from users where id = 1' } },
    );
    fireEvent.click(screen.getByText('toolbox.actions.download'));

    expect(downloadTextFile).toHaveBeenCalledWith(
      expect.stringContaining('SELECT'),
      'formatted.sql',
      expect.objectContaining({ mimeType: 'text/plain' }),
    );
  });
});
