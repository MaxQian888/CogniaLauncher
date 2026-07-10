import { fireEvent, render, screen } from '@testing-library/react';
import MacAddressGenerator from './mac-address-generator';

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

const mockFillRandomValues = jest.fn();
jest.mock('@/lib/toolbox/browser-api', () => ({
  fillRandomValues: (arr: Uint32Array) => mockFillRandomValues(arr),
}));

describe('MacAddressGenerator', () => {
  beforeEach(() => {
    mockFillRandomValues.mockImplementation((arr: Uint32Array) => {
      for (let i = 0; i < arr.length; i++) arr[i] = i;
      return true;
    });
  });

  it('generates MAC addresses using the default uppercase colon-separated format', () => {
    render(<MacAddressGenerator />);
    fireEvent.click(screen.getByText('toolbox.tools.macAddressGenerator.generate'));
    expect(screen.getByDisplayValue(/00:01:02:03:04:05/)).toBeInTheDocument();
  });

  it('shows degraded-environment feedback when secure randomness is unavailable', () => {
    mockFillRandomValues.mockReturnValue(false);
    render(<MacAddressGenerator />);
    fireEvent.click(screen.getByText('toolbox.tools.macAddressGenerator.generate'));
    expect(screen.getByText('toolbox.tools.shared.webCryptoUnavailable')).toBeInTheDocument();
  });
});
