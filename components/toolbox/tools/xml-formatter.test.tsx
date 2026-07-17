import { fireEvent, render, screen } from '@testing-library/react';
import XmlFormatter from './xml-formatter';
import { downloadTextFile } from '@/lib/toolbox/download';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

jest.mock('@/lib/toolbox/download', () => ({
  downloadTextFile: jest.fn().mockResolvedValue('file.xml'),
}));

describe('XmlFormatter', () => {
  it('pretty-prints minified XML input', () => {
    render(<XmlFormatter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.xmlFormatter.placeholder'),
      { target: { value: '<root><child>text</child></root>' } },
    );

    expect(screen.getByDisplayValue(/ <child>text<\/child> /)).toBeInTheDocument();
  });

  it('shows a validation message for malformed XML', () => {
    render(<XmlFormatter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.xmlFormatter.placeholder'),
      { target: { value: '<root><child>text</root>' } },
    );

    expect(screen.getByText(/closing tag/i)).toBeInTheDocument();
  });

  it('downloads the formatted output as formatted.xml', () => {
    render(<XmlFormatter />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.xmlFormatter.placeholder'),
      { target: { value: '<root><child>text</child></root>' } },
    );
    fireEvent.click(screen.getByText('toolbox.actions.download'));

    expect(downloadTextFile).toHaveBeenCalledWith(
      expect.stringContaining('<child>'),
      'formatted.xml',
      expect.objectContaining({ mimeType: 'application/xml' }),
    );
  });
});
