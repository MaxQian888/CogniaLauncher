/**
 * jsonpath-plus ships an ESM `browser` build that jest (jsdom) won't transform.
 * Drop the `browser` export condition so its CJS build is resolved instead — this
 * keeps the test running against the real library rather than a mock.
 *
 * @jest-environment-options {"customExportConditions": ["node", "require", "default"]}
 */
import { fireEvent, render, screen } from '@testing-library/react';
import JsonpathTester from './jsonpath-tester';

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

const SAMPLE_JSON =
  '{"store":{"book":[{"title":"Book A","price":10},{"title":"Book B","price":25}],"bicycle":{"price":99}}}';

function setInputs(expression: string, json: string) {
  fireEvent.change(screen.getByLabelText('toolbox.tools.jsonpathTester.expression'), {
    target: { value: expression },
  });
  fireEvent.change(screen.getAllByRole('textbox')[1], { target: { value: json } });
}

describe('JsonpathTester', () => {
  it('evaluates a JSONPath expression and returns every match', () => {
    render(<JsonpathTester />);

    setInputs('$.store.book[*].title', SAMPLE_JSON);

    expect(screen.getByText(/matchCount.*"count":2/)).toBeInTheDocument();
    const outputValue = (screen.getAllByRole('textbox')[2] as HTMLTextAreaElement).value;
    expect(outputValue).toContain('Book A');
    expect(outputValue).toContain('Book B');
  });

  it('shows invalidJson for a malformed document', () => {
    render(<JsonpathTester />);

    setInputs('$.store', '{invalid json');

    expect(screen.getByText('toolbox.tools.jsonpathTester.invalidJson')).toBeInTheDocument();
  });

  it('shows invalidExpression for a malformed expression', () => {
    render(<JsonpathTester />);

    setInputs('(((', SAMPLE_JSON);

    expect(
      screen.getByText('toolbox.tools.jsonpathTester.invalidExpression'),
    ).toBeInTheDocument();
  });
});
