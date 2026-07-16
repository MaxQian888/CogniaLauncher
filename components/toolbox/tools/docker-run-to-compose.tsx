'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  Shell-aware tokenizer                                                      */
/* -------------------------------------------------------------------------- */

function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let started = false;
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];

    if (ch === '\\') {
      const next = input[i + 1];
      if (next === '\n') {
        i += 2;
        continue;
      }
      if (next === '\r' && input[i + 2] === '\n') {
        i += 3;
        continue;
      }
      if (next !== undefined) {
        current += next;
        started = true;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (ch === "'") {
      started = true;
      i += 1;
      while (i < n && input[i] !== "'") {
        current += input[i];
        i += 1;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      started = true;
      i += 1;
      while (i < n && input[i] !== '"') {
        if (input[i] === '\\') {
          const next = input[i + 1];
          if (next === '"' || next === '\\' || next === '$' || next === '`') {
            current += next;
            i += 2;
            continue;
          }
          if (next === '\n') {
            i += 2;
            continue;
          }
          current += input[i];
          i += 1;
          continue;
        }
        current += input[i];
        i += 1;
      }
      i += 1;
      continue;
    }

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      if (started) {
        tokens.push(current);
        current = '';
        started = false;
      }
      i += 1;
      continue;
    }

    current += ch;
    started = true;
    i += 1;
  }

  if (started) tokens.push(current);
  return tokens;
}

/* -------------------------------------------------------------------------- */
/*  docker run parser                                                          */
/* -------------------------------------------------------------------------- */

interface DockerService {
  name: string;
  image: string;
  ports: string[];
  volumes: string[];
  environment: string[];
  envFile: string[];
  labels: string[];
  networks: string[];
  networkMode?: string;
  restart?: string;
  memLimit?: string;
  cpus?: string;
  workingDir?: string;
  entrypoint?: string;
  user?: string;
  hostname?: string;
  command: string[];
  ignored: string[];
}

const VALUE_LONG = new Set([
  '--name',
  '--publish',
  '--volume',
  '--env',
  '--env-file',
  '--restart',
  '--network',
  '--memory',
  '--cpus',
  '--workdir',
  '--entrypoint',
  '--user',
  '--hostname',
  '--label',
]);

const BOOLEAN_LONG = new Set([
  '--detach',
  '--interactive',
  '--tty',
  '--rm',
  '--init',
  '--privileged',
  '--publish-all',
  '--read-only',
  '--no-healthcheck',
  '--sig-proxy',
  '--quiet',
]);

const SHORT_TO_LONG: Record<string, string> = {
  p: '--publish',
  v: '--volume',
  e: '--env',
  m: '--memory',
  w: '--workdir',
  u: '--user',
  h: '--hostname',
  l: '--label',
};

const BOOLEAN_SHORT = new Set(['d', 'i', 't', 'P']);

function parseDockerRun(input: string): DockerService | null {
  const tokens = tokenize(input);
  if (tokens.length === 0) return null;

  let start = 0;
  if (tokens[start]?.toLowerCase() === 'sudo') start += 1;
  const cmd = tokens[start]?.toLowerCase();
  const sub = tokens[start + 1]?.toLowerCase();
  const isDocker = cmd === 'docker' || cmd === 'docker.exe' || cmd === 'podman';
  if (!isDocker || sub !== 'run') return null;

  const args = tokens.slice(start + 2);

  const svc: DockerService = {
    name: '',
    image: '',
    ports: [],
    volumes: [],
    environment: [],
    envFile: [],
    labels: [],
    networks: [],
    command: [],
    ignored: [],
  };
  const positionals: string[] = [];

  const handle = (name: string, value: string) => {
    switch (name) {
      case '--name':
        svc.name = value;
        break;
      case '--publish':
        svc.ports.push(value);
        break;
      case '--volume':
        svc.volumes.push(value);
        break;
      case '--env':
        svc.environment.push(value);
        break;
      case '--env-file':
        svc.envFile.push(value);
        break;
      case '--restart':
        svc.restart = value;
        break;
      case '--network':
        if (value === 'host' || value === 'none') svc.networkMode = value;
        else svc.networks.push(value);
        break;
      case '--memory':
        svc.memLimit = value;
        break;
      case '--cpus':
        svc.cpus = value;
        break;
      case '--workdir':
        svc.workingDir = value;
        break;
      case '--entrypoint':
        svc.entrypoint = value;
        break;
      case '--user':
        svc.user = value;
        break;
      case '--hostname':
        svc.hostname = value;
        break;
      case '--label':
        svc.labels.push(value);
        break;
      default:
        break;
    }
  };

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];

    // Once the image is found, everything else is the container command.
    if (positionals.length >= 1) {
      positionals.push(token);
      continue;
    }

    const takeNext = (): string => {
      i += 1;
      return args[i] ?? '';
    };

    if (token.startsWith('--')) {
      let name = token;
      let value: string | null = null;
      const eq = token.indexOf('=');
      if (eq !== -1) {
        name = token.slice(0, eq);
        value = token.slice(eq + 1);
      }
      if (VALUE_LONG.has(name)) {
        handle(name, value ?? takeNext());
      } else if (BOOLEAN_LONG.has(name)) {
        // Recognised but irrelevant to compose; drop silently.
      } else {
        svc.ignored.push(name);
        if (value === null) {
          const nxt = args[i + 1];
          if (nxt !== undefined && !nxt.startsWith('-')) takeNext();
        }
      }
      continue;
    }

    if (token.startsWith('-') && token.length > 1) {
      const body = token.slice(1);
      const firstChar = body[0];
      if (SHORT_TO_LONG[firstChar]) {
        const attached = body.slice(1);
        const value = attached.length > 0 ? attached : takeNext();
        handle(SHORT_TO_LONG[firstChar], value);
      } else if (body.split('').every((c) => BOOLEAN_SHORT.has(c))) {
        // Recognised boolean cluster (e.g. -it, -d); drop silently.
      } else {
        svc.ignored.push(token);
      }
      continue;
    }

    positionals.push(token);
  }

  if (positionals.length === 0) return null;

  svc.image = positionals[0];
  svc.command = positionals.slice(1);
  return svc;
}

/* -------------------------------------------------------------------------- */
/*  docker-compose YAML generator                                             */
/* -------------------------------------------------------------------------- */

function q(value: string): string {
  return JSON.stringify(value);
}

function serviceName(name: string, image: string): string {
  if (name) return name;
  const base = image.split('@')[0].split(':')[0].split('/').pop();
  return base && base.length > 0 ? base : 'app';
}

function generateCompose(svc: DockerService): string {
  const name = serviceName(svc.name, svc.image);
  const lines: string[] = ['services:', `  ${name}:`, `    image: ${svc.image}`];

  if (svc.hostname) lines.push(`    hostname: ${svc.hostname}`);
  if (svc.user) lines.push(`    user: ${q(svc.user)}`);
  if (svc.workingDir) lines.push(`    working_dir: ${q(svc.workingDir)}`);
  if (svc.entrypoint) lines.push(`    entrypoint: ${q(svc.entrypoint)}`);

  if (svc.command.length > 0) {
    lines.push('    command:');
    for (const c of svc.command) lines.push(`      - ${q(c)}`);
  }
  if (svc.ports.length > 0) {
    lines.push('    ports:');
    for (const p of svc.ports) lines.push(`      - ${q(p)}`);
  }
  if (svc.volumes.length > 0) {
    lines.push('    volumes:');
    for (const v of svc.volumes) lines.push(`      - ${q(v)}`);
  }
  if (svc.environment.length > 0) {
    lines.push('    environment:');
    for (const e of svc.environment) lines.push(`      - ${q(e)}`);
  }
  if (svc.envFile.length > 0) {
    lines.push('    env_file:');
    for (const f of svc.envFile) lines.push(`      - ${q(f)}`);
  }
  if (svc.labels.length > 0) {
    lines.push('    labels:');
    for (const l of svc.labels) lines.push(`      - ${q(l)}`);
  }
  if (svc.networkMode) lines.push(`    network_mode: ${svc.networkMode}`);
  if (svc.networks.length > 0) {
    lines.push('    networks:');
    for (const nw of svc.networks) lines.push(`      - ${nw}`);
  }
  if (svc.restart) lines.push(`    restart: ${svc.restart}`);
  if (svc.memLimit) lines.push(`    mem_limit: ${q(svc.memLimit)}`);
  if (svc.cpus) lines.push(`    cpus: ${q(svc.cpus)}`);

  return lines.join('\n') + '\n';
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                   */
/* -------------------------------------------------------------------------- */

export default function DockerRunToCompose({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const { output, error, ignored } = useMemo(() => {
    if (!input.trim()) return { output: '', error: null as string | null, ignored: '' };

    if (input.length > TOOLBOX_LIMITS.converterChars) {
      return {
        output: '',
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
        ignored: '',
      };
    }

    const parsed = parseDockerRun(input);
    if (!parsed) {
      return { output: '', error: t('toolbox.tools.dockerRunToCompose.invalidCommand'), ignored: '' };
    }

    return {
      output: generateCompose(parsed),
      error: null,
      ignored: parsed.ignored.join(', '),
    };
  }, [input, t]);

  const getOutput = useCallback(() => output, [output]);
  useToolIO({ onInject: setInput, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.dockerRunToCompose.input')}>
          <ToolTextArea
            label={t('toolbox.tools.dockerRunToCompose.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.dockerRunToCompose.inputPlaceholder')}
            showPaste
            showClear
            rows={6}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {output && ignored && (
          <ToolValidationMessage
            tone="info"
            message={t('toolbox.tools.dockerRunToCompose.ignoredFlags', { flags: ignored })}
          />
        )}

        <ToolSection title={t('toolbox.tools.dockerRunToCompose.output')}>
          <ToolTextArea
            label={t('toolbox.tools.dockerRunToCompose.output')}
            value={output}
            readOnly
            rows={14}
          />
        </ToolSection>
      </div>
    </div>
  );
}
