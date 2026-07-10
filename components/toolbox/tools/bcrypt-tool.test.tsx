import bcrypt from 'bcryptjs';
import { fireEvent, render, screen } from '@testing-library/react';
import BcryptTool from './bcrypt-tool';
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

describe('BcryptTool', () => {
  beforeEach(() => {
    useToolboxStore.setState({ toolPreferences: { 'bcrypt-tool': { mode: 'hash', rounds: 4 } } });
  });

  it('renders the hash mode input and action by default', () => {
    render(<BcryptTool />);

    expect(
      screen.getByPlaceholderText('toolbox.tools.bcryptTool.plainTextPlaceholder'),
    ).toBeInTheDocument();
    expect(screen.getByText('toolbox.tools.bcryptTool.hashButton')).toBeInTheDocument();
  });

  it('shows a validation message when hashing with empty input', () => {
    render(<BcryptTool />);

    fireEvent.click(screen.getByText('toolbox.tools.bcryptTool.hashButton'));

    expect(screen.getByText('toolbox.tools.bcryptTool.missingInput')).toBeInTheDocument();
  });

  it('generates a bcrypt hash for the given text', async () => {
    render(<BcryptTool />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.bcryptTool.plainTextPlaceholder'),
      { target: { value: 'hunter2' } },
    );
    fireEvent.click(screen.getByText('toolbox.tools.bcryptTool.hashButton'));

    expect(await screen.findByText(/^\$2[aby]\$\d{2}\$/)).toBeInTheDocument();
  }, 15000);

  it('verifies a matching plain text against an existing hash', async () => {
    const knownHash = await bcrypt.hash('hunter2', 4);
    useToolboxStore.setState({ toolPreferences: { 'bcrypt-tool': { mode: 'verify', rounds: 4 } } });

    render(<BcryptTool />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.bcryptTool.plainTextPlaceholder'),
      { target: { value: 'hunter2' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.bcryptTool.existingHashPlaceholder'),
      { target: { value: knownHash } },
    );
    fireEvent.click(screen.getByText('toolbox.tools.bcryptTool.verifyButton'));

    expect(await screen.findByText('toolbox.tools.bcryptTool.matchFound')).toBeInTheDocument();
  }, 15000);
});
