import { fireEvent, render, screen } from '@testing-library/react';
import TextToBinary from './text-to-binary';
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

describe('TextToBinary', () => {
  beforeEach(() => {
    useToolboxStore.setState({ toolPreferences: {} });
  });

  it('encodes text into space-separated binary bytes', () => {
    render(<TextToBinary />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.textToBinary.placeholder'), {
      target: { value: 'Hi' },
    });

    expect(screen.getByDisplayValue('01001000 01101001')).toBeInTheDocument();
  });

  it('shows a validation message for invalid decode input', () => {
    render(<TextToBinary />);

    fireEvent.click(
      screen.getByRole('button', { name: 'toolbox.tools.textToBinary.directionEncode' }),
    );
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.textToBinary.placeholder'), {
      target: { value: 'not binary' },
    });

    expect(screen.getByText('toolbox.tools.textToBinary.invalidInput')).toBeInTheDocument();
  });
});
