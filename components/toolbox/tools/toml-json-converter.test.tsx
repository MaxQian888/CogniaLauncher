import { fireEvent, render, screen } from '@testing-library/react';
import TomlJsonConverter from './toml-json-converter';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

describe('TomlJsonConverter', () => {
  it('converts TOML input into formatted JSON output', () => {
    render(<TomlJsonConverter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.tomlJsonConverter.placeholderToml'),
      { target: { value: 'title = "cognia"\nversion = 1' } },
    );

    expect(screen.getByDisplayValue(/"title": "cognia"/)).toBeInTheDocument();
  });

  it('shows guardrail feedback for oversized input', () => {
    render(<TomlJsonConverter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.tomlJsonConverter.placeholderToml'),
      { target: { value: 'a'.repeat(TOOLBOX_LIMITS.converterChars + 1) } },
    );

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });
});
