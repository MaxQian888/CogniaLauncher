import { fireEvent, render, screen } from '@testing-library/react';
import SvgToCss from './svg-to-css';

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

describe('SvgToCss', () => {
  it('produces a CSS background-image data URI from raw SVG markup', () => {
    render(<SvgToCss />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.svgToCss.placeholder'), {
      target: {
        value: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="7" fill="red"/></svg>',
      },
    });

    expect(screen.getByText(/background-image: url\("data:image\/svg\+xml,/)).toBeInTheDocument();
    expect(screen.getByText(/^data:image\/svg\+xml,/)).toBeInTheDocument();
  });

  it('shows a validation message for non-SVG input', () => {
    render(<SvgToCss />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.svgToCss.placeholder'), {
      target: { value: 'just some text' },
    });

    expect(screen.getByText('toolbox.tools.svgToCss.invalidSvg')).toBeInTheDocument();
  });
});
