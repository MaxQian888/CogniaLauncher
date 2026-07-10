import { fireEvent, render, screen } from '@testing-library/react';
import UlidGenerator from './ulid-generator';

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

const mockSupportsRandomValues = jest.fn(() => true);
const mockFillRandomValues = jest.fn();
jest.mock('@/lib/toolbox/browser-api', () => ({
  supportsRandomValues: () => mockSupportsRandomValues(),
  fillRandomValues: (arr: Uint32Array) => mockFillRandomValues(arr),
}));

describe('UlidGenerator', () => {
  beforeEach(() => {
    mockSupportsRandomValues.mockReturnValue(true);
    mockFillRandomValues.mockImplementation((arr: Uint32Array) => {
      arr.fill(0);
      return true;
    });
  });

  it('generates ULIDs with a 26-character Crockford base32 identifier', () => {
    render(<UlidGenerator />);
    fireEvent.click(screen.getByText('toolbox.tools.ulidGenerator.generate'));
    expect(screen.getByDisplayValue(/0000000000000000/)).toBeInTheDocument();
  });

  it('shows degraded-environment feedback when secure randomness is unavailable', () => {
    mockSupportsRandomValues.mockReturnValue(false);
    render(<UlidGenerator />);
    fireEvent.click(screen.getByText('toolbox.tools.ulidGenerator.generate'));
    expect(screen.getByText('toolbox.tools.shared.webCryptoUnavailable')).toBeInTheDocument();
  });
});
