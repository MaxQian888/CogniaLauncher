import { fireEvent, render, screen } from '@testing-library/react';
import DockerRunToCompose from './docker-run-to-compose';

jest.mock('@/components/providers/locale-provider', () => ({
  useLocale: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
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
  'docker run -d --name web -p 8080:80 -v ./html:/usr/share/nginx/html -e NODE_ENV=production --restart unless-stopped nginx:alpine';

function outputValue(): string {
  const textboxes = screen.getAllByRole('textbox') as HTMLTextAreaElement[];
  return textboxes[textboxes.length - 1].value;
}

describe('DockerRunToCompose', () => {
  it('converts a docker run command into a docker-compose service', () => {
    render(<DockerRunToCompose />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.dockerRunToCompose.inputPlaceholder'),
      { target: { value: SAMPLE } },
    );

    const output = outputValue();
    expect(output).toContain('services:');
    expect(output).toContain('image: nginx:alpine');
    expect(output).toContain('- "8080:80"');
    expect(output).toContain('- "./html:/usr/share/nginx/html"');
    expect(output).toContain('- "NODE_ENV=production"');
    expect(output).toContain('restart: unless-stopped');
  });

  it('shows invalidCommand feedback when the input is not a docker run command', () => {
    render(<DockerRunToCompose />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.dockerRunToCompose.inputPlaceholder'),
      { target: { value: 'random text that is not a container command' } },
    );

    expect(
      screen.getByText('toolbox.tools.dockerRunToCompose.invalidCommand'),
    ).toBeInTheDocument();
  });

  it('surfaces unsupported flags in a non-blocking ignoredFlags notice', () => {
    render(<DockerRunToCompose />);

    fireEvent.change(
      screen.getByPlaceholderText('toolbox.tools.dockerRunToCompose.inputPlaceholder'),
      { target: { value: 'docker run --gpus all --name gpu nvidia/cuda:12.0-base' } },
    );

    // The output is still produced (non-blocking) and the ignored flag is named.
    expect(outputValue()).toContain('image: nvidia/cuda:12.0-base');
    expect(screen.getByRole('alert')).toHaveTextContent('--gpus');
  });
});
