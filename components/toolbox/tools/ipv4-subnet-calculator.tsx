'use client';

import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import {
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
  ToolOutputBlock,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import type { ToolComponentProps } from '@/types/toolbox';

interface SubnetResult {
  networkAddress: string;
  broadcastAddress: string;
  netmask: string;
  wildcard: string;
  cidr: number;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  hostClass: string;
  isPrivate: boolean;
}

function intToIp(value: number): string {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 0xff).join('.');
}

function ipToInt(parts: number[]): number {
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function parseOctets(ip: string): number[] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    octets.push(n);
  }
  return octets;
}

function classify(firstOctet: number): string {
  if (firstOctet < 128) return 'A';
  if (firstOctet < 192) return 'B';
  if (firstOctet < 224) return 'C';
  if (firstOctet < 240) return 'D (multicast)';
  return 'E (reserved)';
}

function isPrivate(octets: number[]): boolean {
  const [a, b] = octets;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function computeSubnet(input: string): { result?: SubnetResult; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) return {};
  const [ipPart, cidrPart] = trimmed.split('/');
  const octets = parseOctets(ipPart ?? '');
  if (!octets) return { error: 'invalidIp' };
  const cidr = cidrPart === undefined ? 32 : Number(cidrPart);
  if (!Number.isInteger(cidr) || cidr < 0 || cidr > 32) return { error: 'invalidCidr' };

  const ipInt = ipToInt(octets);
  const maskInt = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const network = (ipInt & maskInt) >>> 0;
  const broadcast = (network | (~maskInt >>> 0)) >>> 0;
  const total = 2 ** (32 - cidr);
  const usable = cidr >= 31 ? (cidr === 32 ? 1 : 2) : total - 2;
  const firstHost = cidr >= 31 ? network : (network + 1) >>> 0;
  const lastHost = cidr >= 31 ? broadcast : (broadcast - 1) >>> 0;

  return {
    result: {
      networkAddress: intToIp(network),
      broadcastAddress: intToIp(broadcast),
      netmask: intToIp(maskInt),
      wildcard: intToIp(~maskInt >>> 0),
      cidr,
      firstHost: intToIp(firstHost),
      lastHost: intToIp(lastHost),
      totalAddresses: total,
      usableHosts: usable,
      hostClass: classify(octets[0]),
      isPrivate: isPrivate(octets),
    },
  };
}

export default function Ipv4SubnetCalculator({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('192.168.1.0/24');
  useToolIO({ onInject: setInput });

  const { result, error } = useMemo(() => computeSubnet(input), [input]);

  const rows: Array<{ label: string; value: string }> = result
    ? [
        { label: t('toolbox.tools.ipv4SubnetCalculator.networkAddress'), value: result.networkAddress },
        { label: t('toolbox.tools.ipv4SubnetCalculator.broadcastAddress'), value: result.broadcastAddress },
        { label: t('toolbox.tools.ipv4SubnetCalculator.netmask'), value: `${result.netmask} (/${result.cidr})` },
        { label: t('toolbox.tools.ipv4SubnetCalculator.wildcard'), value: result.wildcard },
        { label: t('toolbox.tools.ipv4SubnetCalculator.firstHost'), value: result.firstHost },
        { label: t('toolbox.tools.ipv4SubnetCalculator.lastHost'), value: result.lastHost },
        { label: t('toolbox.tools.ipv4SubnetCalculator.totalAddresses'), value: result.totalAddresses.toLocaleString() },
        { label: t('toolbox.tools.ipv4SubnetCalculator.usableHosts'), value: result.usableHosts.toLocaleString() },
      ]
    : [];

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.ipv4SubnetCalculator.input')}>
          <ToolTextArea
            label={t('toolbox.tools.ipv4SubnetCalculator.input')}
            value={input}
            onChange={setInput}
            placeholder="192.168.1.0/24"
            showPaste
            showClear
            rows={1}
            maxLength={64}
          />
        </ToolSection>

        {error && (
          <ToolValidationMessage message={t(`toolbox.tools.ipv4SubnetCalculator.${error}`)} />
        )}

        {result && (
          <ToolSection
            title={t('toolbox.tools.ipv4SubnetCalculator.results')}
            headerRight={
              <div className="flex gap-1.5">
                <Badge variant="secondary">
                  {t('toolbox.tools.ipv4SubnetCalculator.class')} {result.hostClass}
                </Badge>
                <Badge variant={result.isPrivate ? 'default' : 'outline'}>
                  {result.isPrivate
                    ? t('toolbox.tools.ipv4SubnetCalculator.private')
                    : t('toolbox.tools.ipv4SubnetCalculator.public')}
                </Badge>
              </div>
            }
          >
            <div className="space-y-1.5">
              {rows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-sm"
                  data-testid={`subnet-row-${row.label}`}
                >
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="select-all font-mono">{row.value}</span>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <ToolOutputBlock value={rows.map((r) => `${r.label}: ${r.value}`).join('\n')} />
            </div>
          </ToolSection>
        )}
      </div>
    </div>
  );
}
