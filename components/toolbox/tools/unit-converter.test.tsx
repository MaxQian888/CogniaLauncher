import { fireEvent, render, screen } from '@testing-library/react';
import UnitConverter from './unit-converter';
import { useToolboxStore } from '@/lib/stores/toolbox';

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

describe('UnitConverter', () => {
  beforeEach(() => {
    useToolboxStore.setState({ toolPreferences: {} });
  });

  it('converts between the default length units (m -> km) live', () => {
    render(<UnitConverter />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.unitConverter.placeholder'), {
      target: { value: '1000' },
    });

    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('shows a validation message for non-numeric input', () => {
    render(<UnitConverter />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.unitConverter.placeholder'), {
      target: { value: 'abc' },
    });

    expect(screen.getByText('toolbox.tools.unitConverter.invalidNumber')).toBeInTheDocument();
  });
});
