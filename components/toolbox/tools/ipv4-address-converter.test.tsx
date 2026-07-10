import { fireEvent, render, screen } from '@testing-library/react';
import Ipv4AddressConverter from './ipv4-address-converter';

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

describe('Ipv4AddressConverter', () => {
  it('converts a dotted-decimal address into integer, hex, and binary formats', () => {
    render(<Ipv4AddressConverter />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.ipv4AddressConverter.placeholder'),
      { target: { value: '192.168.1.1' } },
    );
    expect(screen.getByText('3232235777')).toBeInTheDocument();
    expect(screen.getByText('0xC0A80101')).toBeInTheDocument();
    expect(screen.getByText('11000000.10101000.00000001.00000001')).toBeInTheDocument();
  });

  it('shows a validation message for an unrecognized format', () => {
    render(<Ipv4AddressConverter />);
    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.ipv4AddressConverter.placeholder'),
      { target: { value: 'not-an-ip' } },
    );
    expect(
      screen.getByText('toolbox.tools.ipv4AddressConverter.invalidFormat'),
    ).toBeInTheDocument();
  });
});
