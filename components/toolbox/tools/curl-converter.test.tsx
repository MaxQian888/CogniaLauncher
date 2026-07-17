import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CurlConverter from './curl-converter';
import { useToolboxStore } from '@/lib/stores/toolbox';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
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

const SAMPLE =
  'curl -X POST https://api.example.com/users -H "Content-Type: application/json" -H "Authorization: Bearer token123" -d \'{"name":"Jane"}\'';

function outputValue(): string {
  const textboxes = screen.getAllByRole('textbox') as HTMLTextAreaElement[];
  return textboxes[textboxes.length - 1].value;
}

describe('CurlConverter', () => {
  beforeEach(() => {
    useToolboxStore.setState({ toolPreferences: {} });
  });

  it('converts a POST cURL with headers and a JSON body into idiomatic fetch code', () => {
    render(<CurlConverter />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.curlConverter.inputPlaceholder'), {
      target: { value: SAMPLE },
    });

    const output = outputValue();
    expect(output).toContain('await fetch(');
    expect(output).toContain('method: "POST"');
    expect(output).toContain('Content-Type');
    expect(output).toContain('Authorization');
    expect(output).toContain('JSON.stringify(');
  });

  it('regenerates Python requests code when the target switches to python', async () => {
    const user = userEvent.setup();
    render(<CurlConverter />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.curlConverter.inputPlaceholder'), {
      target: { value: SAMPLE },
    });

    await user.click(screen.getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'toolbox.tools.curlConverter.targetPython' }));

    const output = outputValue();
    expect(output).toContain('import requests');
    expect(output).toContain('requests.post(');
    expect(output).toContain('json=');
  });

  it('shows invalidCommand feedback for unparseable input while staying usable', () => {
    render(<CurlConverter />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.curlConverter.inputPlaceholder'), {
      target: { value: 'this is not a valid request at all' },
    });

    expect(screen.getByText('toolbox.tools.curlConverter.invalidCommand')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('toolbox.tools.curlConverter.inputPlaceholder')).toBeInTheDocument();
  });
});
