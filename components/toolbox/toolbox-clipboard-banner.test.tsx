import { fireEvent, render, screen } from '@testing-library/react';
import { ToolboxClipboardBanner } from './toolbox-clipboard-banner';
import { useToolboxStore } from '@/lib/stores/toolbox';
import type { ClipboardDetectSuggestion, UnifiedTool } from '@/types/toolbox-runtime';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
}));

let mockSuggestion: ClipboardDetectSuggestion | null = null;
const mockDismiss = jest.fn();
jest.mock('@/hooks/toolbox/use-clipboard-detect', () => ({
  useClipboardDetect: () => ({ suggestion: mockSuggestion, dismiss: mockDismiss }),
}));

const TOOLS = [
  { id: 'builtin:json-formatter', name: 'JSON Formatter' },
] as unknown as UnifiedTool[];

describe('ToolboxClipboardBanner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSuggestion = null;
    useToolboxStore.setState({
      clipboardDetectionEnabled: false,
      clipboardHintDismissed: false,
      pendingToolInput: null,
    });
  });

  it('shows the one-time hint while detection is off', () => {
    render(<ToolboxClipboardBanner allTools={TOOLS} />);
    expect(screen.getByTestId('toolbox-clipboard-hint')).toBeInTheDocument();
  });

  it('enable turns detection on and dismisses the hint permanently', () => {
    render(<ToolboxClipboardBanner allTools={TOOLS} />);
    fireEvent.click(screen.getByTestId('toolbox-clipboard-enable'));

    expect(useToolboxStore.getState().clipboardDetectionEnabled).toBe(true);
    expect(useToolboxStore.getState().clipboardHintDismissed).toBe(true);
  });

  it('renders nothing when the hint was dismissed and detection is off', () => {
    useToolboxStore.setState({ clipboardHintDismissed: true });
    const { container } = render(<ToolboxClipboardBanner allTools={TOOLS} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows suggested tools and forwards the payload on click', () => {
    useToolboxStore.setState({ clipboardDetectionEnabled: true });
    mockSuggestion = {
      payload: '{"a":1}',
      suggestions: [{ toolId: 'builtin:json-formatter', dataType: 'json', confidence: 0.9 }],
    };

    render(<ToolboxClipboardBanner allTools={TOOLS} />);
    fireEvent.click(screen.getByTestId('toolbox-clipboard-open-builtin:json-formatter'));

    const pending = useToolboxStore.getState().pendingToolInput;
    expect(pending?.targetToolId).toBe('builtin:json-formatter');
    expect(pending?.payload).toBe('{"a":1}');
    expect(pending?.dataType).toBe('json');
    expect(mockDismiss).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalled();
  });

  it('dismiss button clears the suggestion', () => {
    useToolboxStore.setState({ clipboardDetectionEnabled: true });
    mockSuggestion = {
      payload: 'x',
      suggestions: [{ toolId: 'builtin:json-formatter', dataType: 'json', confidence: 0.9 }],
    };

    render(<ToolboxClipboardBanner allTools={TOOLS} />);
    fireEvent.click(screen.getByTestId('toolbox-clipboard-dismiss'));
    expect(mockDismiss).toHaveBeenCalled();
  });
});
