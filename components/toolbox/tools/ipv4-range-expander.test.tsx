import { fireEvent, render, screen, within } from '@testing-library/react';
import Ipv4RangeExpander from './ipv4-range-expander';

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

describe('Ipv4RangeExpander', () => {
  it('expands a /29 CIDR block into network, broadcast, host boundaries, and the address list', () => {
    render(<Ipv4RangeExpander />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.ipv4RangeExpander.placeholder'), {
      target: { value: '10.0.0.0/29' },
    });
    expect(
      within(screen.getByTestId('range-row-toolbox.tools.ipv4RangeExpander.networkAddress')).getByText('10.0.0.0'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('range-row-toolbox.tools.ipv4RangeExpander.broadcastAddress')).getByText('10.0.0.7'),
    ).toBeInTheDocument();
    expect(screen.getByText('255.255.255.248 (/29)')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('range-row-toolbox.tools.ipv4RangeExpander.firstUsable')).getByText('10.0.0.1'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('range-row-toolbox.tools.ipv4RangeExpander.lastUsable')).getByText('10.0.0.6'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('range-row-toolbox.tools.ipv4RangeExpander.totalHosts')).getByText('8'),
    ).toBeInTheDocument();
  });

  it('shows a validation message when the CIDR prefix is missing', () => {
    render(<Ipv4RangeExpander />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.ipv4RangeExpander.placeholder'), {
      target: { value: '10.0.0.0' },
    });
    expect(screen.getByText('toolbox.tools.ipv4RangeExpander.missingCidr')).toBeInTheDocument();
  });
});
