import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WslPathConverterCard } from './wsl-path-converter-card';
import { useWslStore } from '@/lib/stores/wsl';
import { DEFAULT_WSL_OVERVIEW_CONTEXT } from '@/lib/wsl/workflow';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({
    copied: false,
    copy: jest.fn().mockResolvedValue(undefined),
  }),
}));

function resetStore() {
  useWslStore.setState({
    savedCommands: [],
    distroTags: {},
    availableTags: ['dev', 'test', 'prod', 'experiment'],
    customProfiles: [],
    backupSchedules: [],
    workflowPresets: [],
    workflowSummaries: [],
    overviewContext: DEFAULT_WSL_OVERVIEW_CONTEXT,
    pathConvertHistory: [],
  });
}

describe('WslPathConverterCard', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetStore();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders title, description, and inputs', () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/x');
    render(<WslPathConverterCard convertPath={convertPath} />);
    expect(screen.getByText('wsl.pathConverter.title')).toBeInTheDocument();
    expect(screen.getByText('wsl.pathConverter.desc')).toBeInTheDocument();
    expect(screen.getByTestId('wsl-path-converter-input')).toBeInTheDocument();
    expect(screen.getByTestId('wsl-path-converter-output')).toBeInTheDocument();
  });

  it('converts Windows → WSL after debounce', async () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/foo');
    render(<WslPathConverterCard convertPath={convertPath} />);

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const input = screen.getByTestId('wsl-path-converter-input');
    await user.type(input, 'C:\\foo');

    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => expect(convertPath).toHaveBeenCalled());
    expect(convertPath).toHaveBeenCalledWith('C:\\foo', undefined, false);

    await waitFor(() => {
      const output = screen.getByTestId('wsl-path-converter-output') as HTMLInputElement;
      expect(output.value).toBe('/mnt/c/foo');
    });
  });

  it('toggles direction badge when toggle button is clicked', async () => {
    const convertPath = jest.fn().mockResolvedValue('');
    render(<WslPathConverterCard convertPath={convertPath} />);

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    expect(screen.getByTestId('wsl-path-converter-direction-badge')).toHaveTextContent('wsl.pathConverter.directionWinToWsl');

    const toggle = screen.getByRole('button', { name: 'wsl.pathConverter.toggleDirection' });
    await user.click(toggle);
    expect(screen.getByTestId('wsl-path-converter-direction-badge')).toHaveTextContent('wsl.pathConverter.directionWslToWin');
  });

  it('shows history chips after a successful conversion and applies them on click', async () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/h');
    render(<WslPathConverterCard convertPath={convertPath} />);

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const input = screen.getByTestId('wsl-path-converter-input');
    await user.type(input, 'C:\\h');
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => {
      expect(screen.getByTestId('wsl-path-converter-history-list')).toBeInTheDocument();
    });

    // Type something else then click the chip to restore.
    await user.clear(input);
    await user.type(input, 'C:\\x');
    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    const chip = screen.getAllByRole('button').find((el) => el.getAttribute('title')?.includes('C:\\h'));
    expect(chip).toBeDefined();
    await user.click(chip!);
    const output = screen.getByTestId('wsl-path-converter-output') as HTMLInputElement;
    expect(output.value).toBe('/mnt/c/h');
  });

  it('displays an error when conversion fails', async () => {
    const convertPath = jest.fn().mockRejectedValue(new Error('bad path'));
    render(<WslPathConverterCard convertPath={convertPath} />);

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const input = screen.getByTestId('wsl-path-converter-input');
    await user.type(input, 'C:\\bad');
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => {
      expect(screen.getByText(/wsl\.pathConverter\.errorPrefix/)).toBeInTheDocument();
    });
  });

  it('clears history when clear button is clicked', async () => {
    const convertPath = jest.fn().mockResolvedValue('/mnt/c/c');
    render(<WslPathConverterCard convertPath={convertPath} />);

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.type(screen.getByTestId('wsl-path-converter-input'), 'C:\\c');
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => expect(screen.getByTestId('wsl-path-converter-clear-history')).toBeInTheDocument());

    await user.click(screen.getByTestId('wsl-path-converter-clear-history'));
    await waitFor(() => {
      expect(screen.queryByTestId('wsl-path-converter-history-list')).not.toBeInTheDocument();
      expect(screen.getByText('wsl.pathConverter.noHistory')).toBeInTheDocument();
    });
  });
});
