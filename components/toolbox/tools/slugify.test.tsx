import { fireEvent, render, screen } from '@testing-library/react';
import Slugify from './slugify';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({ copied: false, error: null, copy: jest.fn(), paste: jest.fn().mockResolvedValue(''), clearError: jest.fn() }),
}));

describe('Slugify', () => {
  it('converts text into a lowercase, ASCII-safe slug by default', () => {
    render(<Slugify />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.slugify.placeholder'), {
      target: { value: 'Héllo World! This is a Tëst' },
    });

    expect(screen.getByDisplayValue('hello-world-this-is-a-test')).toBeInTheDocument();
  });

  it('renders nothing when the input is empty', () => {
    render(<Slugify />);
    expect(screen.queryByText('toolbox.tools.slugify.output')).toBeNull();
  });
});
