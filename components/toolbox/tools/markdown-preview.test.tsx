import { fireEvent, render, screen } from '@testing-library/react';
import MarkdownPreview from './markdown-preview';
import { ToolShell } from '@/components/toolbox/tool-shell';
import { useToolboxStore } from '@/lib/stores/toolbox';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';

const mockCopy = jest.fn();

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: 'en',
  }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/hooks/toolbox/use-toolbox', () => ({
  useToolbox: () => ({ allTools: [] }),
}));

jest.mock('@/hooks/shared/use-clipboard', () => ({
  useCopyToClipboard: () => ({
    copied: false,
    copy: mockCopy,
    paste: jest.fn().mockResolvedValue(''),
  }),
}));

// Minimal markdown→element renderer so renderToStaticMarkup (used by exportHtml)
// produces real HTML tags rather than echoing the raw markdown source. This lets
// the export test distinguish the fixed behaviour from the old bug (which copied
// the raw markdown wrapped in <article>).
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => {
    const text = String(children);
    return (
      <div>
        {text.split('\n').map((line: string, i: number) => {
          if (line.startsWith('# ')) return <h1 key={i}>{line.slice(2)}</h1>;
          if (line.includes('|')) {
            return (
              <table key={i}>
                <tbody>
                  <tr>
                    <td>{line}</td>
                  </tr>
                </tbody>
              </table>
            );
          }
          const parts = line
            .split(/(\*\*[^*]+\*\*)/g)
            .map((part: string, j: number) =>
              /^\*\*[^*]+\*\*$/.test(part) ? <strong key={j}>{part.slice(2, -2)}</strong> : part,
            );
          return <p key={i}>{parts}</p>;
        })}
      </div>
    );
  },
}));

jest.mock('remark-gfm', () => ({
  __esModule: true,
  default: () => undefined,
}));

jest.mock('rehype-highlight', () => ({
  __esModule: true,
  default: () => undefined,
}));

describe('MarkdownPreview', () => {
  beforeEach(() => {
    mockCopy.mockClear();
    useToolboxStore.setState({ pendingToolInput: null });
  });

  it('renders the editor input in split mode by default', () => {
    render(<MarkdownPreview />);

    expect(
      screen.getByPlaceholderText('toolbox.tools.markdownPreview.editorPlaceholder'),
    ).toBeInTheDocument();
  });

  it('shows truncation message for oversized markdown input', () => {
    render(<MarkdownPreview />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.markdownPreview.editorPlaceholder'), {
      target: { value: '# Title\n' + 'a'.repeat(TOOLBOX_LIMITS.markdownPreviewChars + 100) },
    });

    expect(screen.getByText('toolbox.tools.markdownPreview.previewTruncated')).toBeInTheDocument();
  });

  it('exports the RENDERED HTML, not the raw markdown source', () => {
    render(<MarkdownPreview />);
    fireEvent.change(screen.getByPlaceholderText('toolbox.tools.markdownPreview.editorPlaceholder'), {
      target: { value: '# Title\n\n**bold** text\n\n| a | b |' },
    });

    fireEvent.click(screen.getByText('toolbox.tools.markdownPreview.exportHtml'));

    expect(mockCopy).toHaveBeenCalledTimes(1);
    const html = mockCopy.mock.calls[0][0] as string;
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<table>');
    // The old bug copied the raw markdown — it must no longer appear verbatim.
    expect(html).not.toContain('**bold**');
  });

  it('injects forwarded markdown through the tool shell into the editor', () => {
    useToolboxStore.setState({
      pendingToolInput: {
        targetToolId: 'builtin:markdown-preview',
        payload: '# Injected heading',
        sourceToolId: null,
        ts: 1,
      },
    });

    render(
      <ToolShell tool={{ id: 'builtin:markdown-preview' }}>
        <MarkdownPreview />
      </ToolShell>,
    );

    expect(
      screen.getByPlaceholderText('toolbox.tools.markdownPreview.editorPlaceholder'),
    ).toHaveValue('# Injected heading');
  });
});
