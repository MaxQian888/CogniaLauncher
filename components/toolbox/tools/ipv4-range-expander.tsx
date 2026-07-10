'use client';

import { useCallback, useMemo, useState } from 'react';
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

const MAX_ADDRESS_LIST = 256;

interface RangeResult {
  cidr: number;
  networkAddress: string;
  broadcastAddress: string;
  netmask: string;
  wildcard: string;
  firstUsable: string;
  lastUsable: string;
  totalHosts: number;
  addresses: string[];
  truncated: boolean;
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

function computeRange(input: string): { result?: RangeResult; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) return {};
  if (!trimmed.includes('/')) return { error: 'missingCidr' };

  const [ipPart, cidrPart] = trimmed.split('/');
  const octets = parseOctets(ipPart ?? '');
  if (!octets) return { error: 'invalidIp' };

  const cidr = Number(cidrPart);
  if (!Number.isInteger(cidr) || cidr < 0 || cidr > 32) return { error: 'invalidCidr' };

  const ipInt = ipToInt(octets);
  const maskInt = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const network = (ipInt & maskInt) >>> 0;
  const broadcast = (network | (~maskInt >>> 0)) >>> 0;
  const totalHosts = 2 ** (32 - cidr);
  const firstUsable = cidr >= 31 ? network : (network + 1) >>> 0;
  const lastUsable = cidr >= 31 ? broadcast : (broadcast - 1) >>> 0;

  const listCount = Math.min(totalHosts, MAX_ADDRESS_LIST);
  const addresses = Array.from({ length: listCount }, (_, i) => intToIp((network + i) >>> 0));

  return {
    result: {
      cidr,
      networkAddress: intToIp(network),
      broadcastAddress: intToIp(broadcast),
      netmask: intToIp(maskInt),
      wildcard: intToIp(~maskInt >>> 0),
      firstUsable: intToIp(firstUsable),
      lastUsable: intToIp(lastUsable),
      totalHosts,
      addresses,
      truncated: totalHosts > MAX_ADDRESS_LIST,
    },
  };
}

export default function Ipv4RangeExpander({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [input, setInput] = useState('');

  const { result, error } = useMemo(() => computeRange(input), [input]);

  const getOutput = useCallback(() => {
    if (!result) return '';
    return [
      `${t('toolbox.tools.ipv4RangeExpander.networkAddress')}: ${result.networkAddress}`,
      `${t('toolbox.tools.ipv4RangeExpander.broadcastAddress')}: ${result.broadcastAddress}`,
      `${t('toolbox.tools.ipv4RangeExpander.netmask')}: ${result.netmask}`,
      `${t('toolbox.tools.ipv4RangeExpander.wildcard')}: ${result.wildcard}`,
      `${t('toolbox.tools.ipv4RangeExpander.firstUsable')}: ${result.firstUsable}`,
      `${t('toolbox.tools.ipv4RangeExpander.lastUsable')}: ${result.lastUsable}`,
      `${t('toolbox.tools.ipv4RangeExpander.totalHosts')}: ${result.totalHosts}`,
      ...result.addresses,
    ].join('\n');
  }, [result, t]);

  useToolIO({ onInject: setInput, getOutput });

  const rows: Array<{ label: string; value: string }> = result
    ? [
        { label: t('toolbox.tools.ipv4RangeExpander.networkAddress'), value: result.networkAddress },
        { label: t('toolbox.tools.ipv4RangeExpander.broadcastAddress'), value: result.broadcastAddress },
        { label: t('toolbox.tools.ipv4RangeExpander.netmask'), value: `${result.netmask} (/${result.cidr})` },
        { label: t('toolbox.tools.ipv4RangeExpander.wildcard'), value: result.wildcard },
        { label: t('toolbox.tools.ipv4RangeExpander.firstUsable'), value: result.firstUsable },
        { label: t('toolbox.tools.ipv4RangeExpander.lastUsable'), value: result.lastUsable },
        { label: t('toolbox.tools.ipv4RangeExpander.totalHosts'), value: result.totalHosts.toLocaleString() },
      ]
    : [];

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.ipv4RangeExpander.input')}>
          <ToolTextArea
            label={t('toolbox.tools.ipv4RangeExpander.input')}
            value={input}
            onChange={setInput}
            placeholder={t('toolbox.tools.ipv4RangeExpander.placeholder')}
            showPaste
            showClear
            rows={1}
            maxLength={64}
          />
        </ToolSection>

        {error && (
          <ToolValidationMessage message={t(`toolbox.tools.ipv4RangeExpander.${error}`)} />
        )}

        {result && (
          <>
            <ToolSection title={t('toolbox.tools.ipv4RangeExpander.results')}>
              <div className="space-y-1.5">
                {rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-sm"
                    data-testid={`range-row-${row.label}`}
                  >
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className="select-all font-mono">{row.value}</span>
                  </div>
                ))}
              </div>
            </ToolSection>

            <ToolSection
              title={t('toolbox.tools.ipv4RangeExpander.addressList')}
              headerRight={
                result.truncated ? (
                  <Badge variant="outline" className="font-mono text-xs">
                    {t('toolbox.tools.ipv4RangeExpander.addressListTruncated', {
                      shown: result.addresses.length,
                      total: result.totalHosts,
                    })}
                  </Badge>
                ) : null
              }
            >
              <div className="max-h-64 overflow-y-auto rounded-md border bg-muted/30 p-2 font-mono text-xs">
                {result.addresses.map((addr) => (
                  <div key={addr}>{addr}</div>
                ))}
              </div>
              <div className="mt-3">
                <ToolOutputBlock value={result.addresses.join('\n')} />
              </div>
            </ToolSection>
          </>
        )}
      </div>
    </div>
  );
}
