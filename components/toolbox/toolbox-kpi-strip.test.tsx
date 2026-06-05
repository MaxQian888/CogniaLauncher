import { render, screen, fireEvent } from '@testing-library/react';
import { ToolboxKpiStrip } from './toolbox-kpi-strip';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (params) {
        return `${key}:${Object.entries(params)
          .map(([k, v]) => `${k}=${v}`)
          .join(',')}`;
      }
      return key;
    },
  }),
}));

const baseProps = {
  totalTools: 20,
  builtInCount: 16,
  pluginCount: 4,
  favoritesCount: 5,
  recentSevenDayCount: 3,
  newToolsCount: 2,
};

describe('ToolboxKpiStrip', () => {
  it('renders all five KPI cards', () => {
    render(<ToolboxKpiStrip {...baseProps} />);
    expect(screen.getByTestId('toolbox-kpi-strip')).toBeInTheDocument();
    expect(screen.getByTestId('toolbox-kpi-total')).toBeInTheDocument();
    expect(screen.getByTestId('toolbox-kpi-favorites')).toBeInTheDocument();
    expect(screen.getByTestId('toolbox-kpi-recent')).toBeInTheDocument();
    expect(screen.getByTestId('toolbox-kpi-new')).toBeInTheDocument();
    expect(screen.getByTestId('toolbox-kpi-builtin-ratio')).toBeInTheDocument();
  });

  it('shows the metric values', () => {
    render(<ToolboxKpiStrip {...baseProps} />);
    expect(screen.getByTestId('toolbox-kpi-total')).toHaveTextContent('20');
    expect(screen.getByTestId('toolbox-kpi-favorites')).toHaveTextContent('5');
    expect(screen.getByTestId('toolbox-kpi-recent')).toHaveTextContent('3');
    expect(screen.getByTestId('toolbox-kpi-new')).toHaveTextContent('2');
  });

  it('passes built-in / plugin split into the caption', () => {
    render(<ToolboxKpiStrip {...baseProps} />);
    expect(screen.getByTestId('toolbox-kpi-total')).toHaveTextContent(
      'builtIn=16,plugin=4',
    );
  });

  it('computes built-in ratio percentage', () => {
    render(<ToolboxKpiStrip {...baseProps} />);
    expect(screen.getByTestId('toolbox-kpi-builtin-ratio')).toHaveTextContent('80%');
  });

  it('renders 0% ratio when there are no tools', () => {
    render(
      <ToolboxKpiStrip
        {...baseProps}
        totalTools={0}
        builtInCount={0}
        pluginCount={0}
      />,
    );
    expect(screen.getByTestId('toolbox-kpi-builtin-ratio')).toHaveTextContent('0%');
  });

  it('invokes jump callbacks on click', () => {
    const onJumpFavorites = jest.fn();
    const onJumpRecent = jest.fn();
    const onJumpNew = jest.fn();
    render(
      <ToolboxKpiStrip
        {...baseProps}
        onJumpFavorites={onJumpFavorites}
        onJumpRecent={onJumpRecent}
        onJumpNew={onJumpNew}
      />,
    );
    fireEvent.click(screen.getByTestId('toolbox-kpi-favorites'));
    fireEvent.click(screen.getByTestId('toolbox-kpi-recent'));
    fireEvent.click(screen.getByTestId('toolbox-kpi-new'));
    expect(onJumpFavorites).toHaveBeenCalledTimes(1);
    expect(onJumpRecent).toHaveBeenCalledTimes(1);
    expect(onJumpNew).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard activation on clickable cards', () => {
    const onJumpFavorites = jest.fn();
    render(<ToolboxKpiStrip {...baseProps} onJumpFavorites={onJumpFavorites} />);
    const card = screen.getByTestId('toolbox-kpi-favorites');
    expect(card).toHaveAttribute('role', 'button');
    expect(card).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(onJumpFavorites).toHaveBeenCalledTimes(1);
  });

  it('does not make cards interactive without callbacks', () => {
    render(<ToolboxKpiStrip {...baseProps} />);
    expect(screen.getByTestId('toolbox-kpi-favorites')).not.toHaveAttribute('role');
  });
});
