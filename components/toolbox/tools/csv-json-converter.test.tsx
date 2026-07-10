import { fireEvent, render, screen } from '@testing-library/react';
import CsvJsonConverter from './csv-json-converter';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

describe('CsvJsonConverter', () => {
  it('converts CSV input with a header row into a JSON array of objects', () => {
    render(<CsvJsonConverter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.csvJsonConverter.placeholderCsv'),
      { target: { value: 'name,age\nJane,30' } },
    );

    expect(screen.getByDisplayValue(/"name": "Jane"/)).toBeInTheDocument();
  });

  it('shows guardrail feedback for oversized input', () => {
    render(<CsvJsonConverter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.csvJsonConverter.placeholderCsv'),
      { target: { value: 'a'.repeat(TOOLBOX_LIMITS.converterChars + 1) } },
    );

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });
});
