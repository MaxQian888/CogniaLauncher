import { fireEvent, render, screen, within } from '@testing-library/react';
import Ipv4SubnetCalculator from './ipv4-subnet-calculator';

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

describe('Ipv4SubnetCalculator', () => {
  it('computes network, broadcast, and usable hosts for the default /24', () => {
    render(<Ipv4SubnetCalculator />);
    expect(screen.getByText('192.168.1.255')).toBeInTheDocument(); // broadcast
    expect(screen.getByText('254')).toBeInTheDocument(); // usable hosts
    expect(screen.getByText('192.168.1.1')).toBeInTheDocument(); // first host
  });

  it('handles /31 point-to-point links (2 usable hosts, no -2)', () => {
    render(<Ipv4SubnetCalculator />);
    fireEvent.change(screen.getByPlaceholderText('192.168.1.0/24'), {
      target: { value: '10.0.0.0/31' },
    });
    const usableRow = screen.getByTestId(
      'subnet-row-toolbox.tools.ipv4SubnetCalculator.usableHosts',
    );
    expect(within(usableRow).getByText('2')).toBeInTheDocument();
  });

  it('shows an error for an invalid CIDR prefix', () => {
    render(<Ipv4SubnetCalculator />);
    fireEvent.change(screen.getByPlaceholderText('192.168.1.0/24'), {
      target: { value: '192.168.1.0/33' },
    });
    expect(screen.getByText('toolbox.tools.ipv4SubnetCalculator.invalidCidr')).toBeInTheDocument();
  });

  it('shows an error for a malformed IP', () => {
    render(<Ipv4SubnetCalculator />);
    fireEvent.change(screen.getByPlaceholderText('192.168.1.0/24'), {
      target: { value: '999.1.1.1/24' },
    });
    expect(screen.getByText('toolbox.tools.ipv4SubnetCalculator.invalidIp')).toBeInTheDocument();
  });
});
