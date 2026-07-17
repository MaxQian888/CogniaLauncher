import { fireEvent, render, screen } from '@testing-library/react';
import YamlJsonConverter from './yaml-json-converter';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import { downloadTextFile } from '@/lib/toolbox/download';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

jest.mock('@/lib/toolbox/download', () => ({
  downloadTextFile: jest.fn().mockResolvedValue('file.json'),
}));

describe('YamlJsonConverter', () => {
  it('converts YAML input into formatted JSON output', () => {
    render(<YamlJsonConverter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.yamlJsonConverter.placeholderYaml'),
      { target: { value: 'name: cognia\nversion: 1' } },
    );

    expect(screen.getByDisplayValue(/"name": "cognia"/)).toBeInTheDocument();
  });

  it('shows guardrail feedback for oversized input', () => {
    render(<YamlJsonConverter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.yamlJsonConverter.placeholderYaml'),
      { target: { value: 'a'.repeat(TOOLBOX_LIMITS.converterChars + 1) } },
    );

    expect(screen.getByText('toolbox.tools.shared.inputTooLarge')).toBeInTheDocument();
  });

  it('downloads JSON output as converted.json in the yamlToJson direction', () => {
    render(<YamlJsonConverter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.yamlJsonConverter.placeholderYaml'),
      { target: { value: 'name: cognia\nversion: 1' } },
    );
    fireEvent.click(screen.getByText('toolbox.actions.download'));

    expect(downloadTextFile).toHaveBeenCalledWith(
      expect.stringContaining('"name"'),
      'converted.json',
      expect.objectContaining({ mimeType: 'application/json' }),
    );
  });
});
