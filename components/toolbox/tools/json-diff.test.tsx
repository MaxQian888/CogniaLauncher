import { fireEvent, render, screen } from '@testing-library/react';
import JsonDiff from './json-diff';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({ t: (key: string) => key, locale: 'en' }),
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

function setDocs(left: string, right: string) {
  const boxes = screen.getAllByRole('textbox');
  fireEvent.change(boxes[0], { target: { value: left } });
  fireEvent.change(boxes[1], { target: { value: right } });
}

describe('JsonDiff', () => {
  it('reports a CHANGE row with the dotted path for a changed nested field', () => {
    render(<JsonDiff />);

    setDocs('{"user":{"name":"Ann","age":30}}', '{"user":{"name":"Bob","age":30}}');

    expect(screen.getByText('toolbox.tools.jsonDiff.changeChange')).toBeInTheDocument();
    expect(screen.getByText('user.name')).toBeInTheDocument();
    expect(screen.getByText('"Bob"')).toBeInTheDocument();
  });

  it('flags an invalid left document', () => {
    render(<JsonDiff />);

    setDocs('not json', '{"a":1}');

    expect(screen.getByText('toolbox.tools.jsonDiff.invalidLeft')).toBeInTheDocument();
  });

  it('reports no differences for structurally identical documents', () => {
    render(<JsonDiff />);

    setDocs('{"a":1,"b":[1,2]}', '{"a":1,"b":[1,2]}');

    expect(screen.getByText('toolbox.tools.jsonDiff.noDifferences')).toBeInTheDocument();
  });
});
