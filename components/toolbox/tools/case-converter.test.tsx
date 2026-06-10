import { fireEvent, render, screen } from '@testing-library/react';
import CaseConverter from './case-converter';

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

function typeInput(value: string) {
  fireEvent.change(screen.getByPlaceholderText('toolbox.tools.caseConverter.placeholder'), {
    target: { value },
  });
}

describe('CaseConverter', () => {
  it('produces the standard cases from space-separated words', () => {
    render(<CaseConverter />);
    typeInput('hello world example');
    expect(screen.getByText('helloWorldExample')).toBeInTheDocument();
    expect(screen.getByText('HelloWorldExample')).toBeInTheDocument();
    expect(screen.getByText('hello_world_example')).toBeInTheDocument();
    expect(screen.getByText('HELLO_WORLD_EXAMPLE')).toBeInTheDocument();
    expect(screen.getByText('hello-world-example')).toBeInTheDocument();
  });

  it('splits camelCase and PascalCase input into words', () => {
    render(<CaseConverter />);
    typeInput('getHTTPResponseCode');
    expect(screen.getByText('get_http_response_code')).toBeInTheDocument();
    expect(screen.getByText('get-http-response-code')).toBeInTheDocument();
  });

  it('renders nothing until there is input', () => {
    render(<CaseConverter />);
    expect(screen.queryByText('toolbox.tools.caseConverter.results')).toBeNull();
  });
});
