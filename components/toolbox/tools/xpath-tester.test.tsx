import { fireEvent, render, screen } from '@testing-library/react';
import XpathTester from './xpath-tester';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key} ${JSON.stringify(values)}` : key,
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
}));

const SAMPLE_XML =
  '<library><book lang="en"><title>Book A</title></book><book lang="zh"><title>Book B</title></book></library>';

function setInputs(expression: string, xml: string) {
  fireEvent.change(screen.getByLabelText('toolbox.tools.xpathTester.expression'), {
    target: { value: expression },
  });
  fireEvent.change(screen.getAllByRole('textbox')[1], { target: { value: xml } });
}

describe('XpathTester', () => {
  it('evaluates an XPath expression and reports the matched node', () => {
    render(<XpathTester />);

    setInputs('//book[@lang="en"]/title', SAMPLE_XML);

    expect(screen.getByText(/matchCount.*"count":1/)).toBeInTheDocument();
    expect(screen.getByDisplayValue('<title>Book A</title>')).toBeInTheDocument();
  });

  it('shows invalidXml for a malformed document', () => {
    render(<XpathTester />);

    setInputs('//book', '<library><book></library>');

    expect(screen.getByText('toolbox.tools.xpathTester.invalidXml')).toBeInTheDocument();
  });

  it('shows invalidExpression for a syntactically invalid expression', () => {
    render(<XpathTester />);

    setInputs('//[', SAMPLE_XML);

    expect(
      screen.getByText('toolbox.tools.xpathTester.invalidExpression'),
    ).toBeInTheDocument();
  });
});
