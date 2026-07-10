import { fireEvent, render, screen } from '@testing-library/react';
import JsonToTypescript from './json-to-typescript';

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

describe('JsonToTypescript', () => {
  it('infers a nested interface tree from pasted JSON', () => {
    render(<JsonToTypescript />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.jsonToTypescript.placeholder'), {
      target: { value: '{"name":"Cognia","active":true,"tags":["a","b"],"address":{"city":"NY"}}' },
    });

    expect(screen.getByDisplayValue(/interface RootObject \{/)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/name: string;/)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/tags: string\[\];/)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/address: Address;/)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/interface Address \{/)).toBeInTheDocument();
  });

  it('shows a validation message for invalid JSON', () => {
    render(<JsonToTypescript />);

    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.jsonToTypescript.placeholder'), {
      target: { value: 'not json' },
    });

    expect(screen.getByText('toolbox.tools.jsonToTypescript.invalidJson')).toBeInTheDocument();
  });
});
