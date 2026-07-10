import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import EnvInspector from './env-inspector';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
  }),
}));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/lib/tauri', () => ({ isTauri: () => true, envvarListAll: jest.fn() }));

import { envvarListAll } from '@/lib/tauri';

describe('EnvInspector', () => {
  it('lists variables and filters by query', async () => {
    (envvarListAll as jest.Mock).mockResolvedValue({
      PATH: '/usr/bin',
      HOME: '/home/user',
      FOO: 'bar',
    });
    render(<EnvInspector />);
    await waitFor(() => expect(screen.getByText('PATH')).toBeInTheDocument());
    expect(screen.getByText('HOME')).toBeInTheDocument();

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.envInspector.searchPlaceholder'),
      { target: { value: 'foo' } },
    );
    await waitFor(() => expect(screen.queryByText('HOME')).toBeNull());
    expect(screen.getByText('FOO')).toBeInTheDocument();
  });
});
