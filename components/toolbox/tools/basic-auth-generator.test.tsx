import { TextEncoder, TextDecoder } from 'node:util';
import { fireEvent, render, screen } from '@testing-library/react';
import BasicAuthGenerator from './basic-auth-generator';

// jsdom does not expose Node's TextEncoder/TextDecoder globals by default;
// the component's UTF-8 safe base64 helpers rely on them.
if (typeof globalThis.TextEncoder === 'undefined') {
  globalThis.TextEncoder = TextEncoder as unknown as typeof globalThis.TextEncoder;
}
if (typeof globalThis.TextDecoder === 'undefined') {
  globalThis.TextDecoder = TextDecoder as unknown as typeof globalThis.TextDecoder;
}

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

describe('BasicAuthGenerator', () => {
  it('encodes a username and password into a Basic auth header', () => {
    render(<BasicAuthGenerator />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.basicAuthGenerator.usernamePlaceholder'), {
      target: { value: 'admin' },
    });
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.basicAuthGenerator.passwordPlaceholder'), {
      target: { value: 'secret' },
    });

    expect(screen.getByText('Basic YWRtaW46c2VjcmV0')).toBeInTheDocument();
  });

  it('shows a validation message when a decoded token has no user:pass separator', () => {
    render(<BasicAuthGenerator />);
    fireEvent.click(screen.getByText('toolbox.tools.basicAuthGenerator.toggleMode'));
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.basicAuthGenerator.tokenPlaceholder'), {
      target: { value: 'aGVsbG8=' },
    });

    expect(screen.getByText('toolbox.tools.basicAuthGenerator.invalidToken')).toBeInTheDocument();
  });
});
