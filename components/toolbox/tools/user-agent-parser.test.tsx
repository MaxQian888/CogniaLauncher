import { fireEvent, render, screen } from '@testing-library/react';
import UserAgentParser from './user-agent-parser';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

describe('UserAgentParser', () => {
  it('parses a user agent string into browser, engine, and os fields', () => {
    render(<UserAgentParser />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.userAgentParser.placeholder'), {
      target: { value: CHROME_UA },
    });

    expect(screen.getByTestId('ua-browser-name')).toHaveTextContent('Chrome');
    expect(screen.getByTestId('ua-engine-name')).toHaveTextContent('Blink');
    expect(screen.getByTestId('ua-os-name')).toHaveTextContent('Windows');
  });

  it('renders nothing when the input is empty', () => {
    render(<UserAgentParser />);
    expect(screen.queryByTestId('ua-browser-name')).toBeNull();
  });
});
