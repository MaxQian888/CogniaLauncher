import { render, screen } from '@testing-library/react';
import { CompactOverlayHeader } from './compact-overlay-header';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/lib/platform', () => ({
  isTauri: () => false,
}));

describe('CompactOverlayHeader', () => {
  it('renders a draggable header with title and hide control', () => {
    render(<CompactOverlayHeader />);

    const header = screen.getByTestId('compact-overlay-header');
    expect(header).toHaveAttribute('data-tauri-drag-region');
    expect(screen.getByText('toolbox.overlay.title')).toBeInTheDocument();
    expect(screen.getByTestId('compact-overlay-hide')).toBeInTheDocument();
  });
});
