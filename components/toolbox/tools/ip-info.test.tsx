import { render, screen, waitFor } from '@testing-library/react';
import IpInfo from './ip-info';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));
jest.mock('@/lib/tauri', () => ({
  isTauri: () => true,
  getNetworkInterfaces: jest.fn(),
  toolboxGetPublicIp: jest.fn(),
}));

import { getNetworkInterfaces } from '@/lib/tauri';

describe('IpInfo', () => {
  it('renders active network interfaces', async () => {
    (getNetworkInterfaces as jest.Mock).mockResolvedValue([
      {
        name: 'eth0',
        macAddress: '00:11:22:33:44:55',
        ipAddresses: ['192.168.1.5'],
        totalReceived: 0,
        totalTransmitted: 0,
        totalReceivedHuman: '1 KB',
        totalTransmittedHuman: '2 KB',
        mtu: 1500,
        totalPacketsReceived: 0,
        totalPacketsTransmitted: 0,
        totalErrorsOnReceived: 0,
        totalErrorsOnTransmitted: 0,
      },
    ]);
    render(<IpInfo />);
    await waitFor(() => expect(screen.getByText('eth0')).toBeInTheDocument());
    expect(screen.getByText('192.168.1.5')).toBeInTheDocument();
  });
});
