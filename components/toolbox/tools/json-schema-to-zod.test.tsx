import { fireEvent, render, screen } from '@testing-library/react';
import JsonSchemaToZod from './json-schema-to-zod';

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

const SAMPLE =
  '{"type":"object","properties":{"name":{"type":"string"},"age":{"type":"integer","minimum":0}},"required":["name"]}';

function outputValue(): string {
  const textboxes = screen.getAllByRole('textbox') as HTMLTextAreaElement[];
  return textboxes[textboxes.length - 1].value;
}

describe('JsonSchemaToZod', () => {
  it('converts an object schema into a Zod validator', () => {
    render(<JsonSchemaToZod />);

    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: SAMPLE } });

    const output = outputValue();
    expect(output).toContain('import { z } from "zod"');
    expect(output).toContain('z.object');
    expect(output).toContain('"name": z.string()');
    expect(output).toContain('"age": z.number().int().gte(0).optional()');
  });

  it('shows invalidSchema feedback for malformed JSON', () => {
    render(<JsonSchemaToZod />);

    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '{ not valid json' } });

    expect(screen.getByText('toolbox.tools.jsonSchemaToZod.invalidSchema')).toBeInTheDocument();
  });
});
