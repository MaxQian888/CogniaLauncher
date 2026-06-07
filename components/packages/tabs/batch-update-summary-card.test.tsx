import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BatchUpdateSummaryCard } from './batch-update-summary-card';
import type { BatchUpdateSummary } from '@/types/packages';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

const baseSummary: BatchUpdateSummary = {
  updated: 3,
  failed: 0,
  alreadyInstalled: 0,
  alreadyLatest: 0,
  pinnedSoft: 0,
  pinnedBlocked: 0,
  pinnedGated: 0,
  ignored: 0,
  unknown: 0,
  totalSkipped: 0,
};

describe('BatchUpdateSummaryCard', () => {
  it('always shows the updated bucket and hides empty buckets', () => {
    render(<BatchUpdateSummaryCard summary={baseSummary} />);
    expect(screen.getByTestId('batch-update-summary')).toBeInTheDocument();
    expect(screen.getByText(/batchSummary\.updated/)).toBeInTheDocument();
    expect(screen.queryByTestId('batch-summary-pinned')).not.toBeInTheDocument();
    expect(screen.queryByTestId('batch-summary-ignored')).not.toBeInTheDocument();
    expect(screen.queryByTestId('batch-summary-failed')).not.toBeInTheDocument();
  });

  it('shows pinned/ignored/failed buckets when populated', () => {
    render(
      <BatchUpdateSummaryCard
        summary={{
          ...baseSummary,
          pinnedSoft: 1,
          pinnedBlocked: 2,
          pinnedGated: 1,
          ignored: 4,
          failed: 1,
          totalSkipped: 8,
        }}
      />,
    );
    expect(screen.getByTestId('batch-summary-pinned')).toHaveTextContent(
      '"count":4',
    );
    expect(screen.getByTestId('batch-summary-ignored')).toBeInTheDocument();
    expect(screen.getByTestId('batch-summary-failed')).toBeInTheDocument();
  });

  it('invokes onDismiss', async () => {
    const onDismiss = jest.fn();
    const user = userEvent.setup();
    render(<BatchUpdateSummaryCard summary={baseSummary} onDismiss={onDismiss} />);
    await user.click(screen.getByTestId('batch-summary-dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
