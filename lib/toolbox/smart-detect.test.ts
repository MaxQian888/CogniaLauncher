import { acceptsDataType, detect, suggestToolsForInput } from './smart-detect';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';

const topType = (input: string) => detect(input)[0]?.dataType;

describe('detect', () => {
  it('returns [] for empty input', () => {
    expect(detect('')).toEqual([]);
    expect(detect('   ')).toEqual([]);
  });

  it('bails out on over-large input', () => {
    expect(detect('a'.repeat(TOOLBOX_LIMITS.detectScanChars + 1))).toEqual([]);
  });

  it('detects JSON objects and arrays', () => {
    expect(topType('{"a":1,"b":[2,3]}')).toBe('json');
    expect(topType('[1,2,3]')).toBe('json');
  });

  it('detects a JWT and does NOT mis-classify it as JSON', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0IiwibmFtZSI6IkNvZ25pYSJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    const types = detect(jwt).map((d) => d.dataType);
    expect(types[0]).toBe('jwt');
    expect(types).not.toContain('json');
  });

  it('detects UUID, URL, ISO datetime, and unix timestamps', () => {
    expect(topType('550e8400-e29b-41d4-a716-446655440000')).toBe('uuid');
    expect(topType('https://example.com/p?q=1')).toBe('url');
    expect(topType('2026-06-10T12:00:00Z')).toBe('iso-datetime');
    expect(detect('1718000000').map((d) => d.dataType)).toContain('unix-timestamp');
    expect(detect('1718000000000').map((d) => d.dataType)).toContain('unix-timestamp');
  });

  it('detects colors', () => {
    expect(topType('#3b82f6')).toBe('color');
    expect(topType('rgb(59, 130, 246)')).toBe('color');
  });

  it('detects XML, CSV, and TOML structures', () => {
    expect(topType('<root><child>hi</child></root>')).toBe('xml');
    expect(detect('name,age\nJane,30\nJohn,25').map((d) => d.dataType)).toContain('csv');
    expect(
      detect('[package]\nname = "cognia"\nversion = "1.0"').map((d) => d.dataType),
    ).toContain('toml');
  });

  it('distinguishes base64url (has -/_) from standard base64', () => {
    expect(detect('aGVsbG8td29ybGQ_').map((d) => d.dataType)).toContain('base64url');
    const std = detect('SGVsbG8sIENvZ25pYSE=').map((d) => d.dataType);
    expect(std).toContain('base64');
    expect(std).not.toContain('base64url');
  });

  it('always includes a low-confidence text fallback that is thresholded out', () => {
    const prose = detect('just some plain words here');
    expect(prose.some((d) => d.dataType === 'text')).toBe(true);
    expect(prose.every((d) => d.dataType === 'text')).toBe(true);
  });
});

describe('acceptsDataType', () => {
  it('matches exact and widens base64 -> base64url', () => {
    expect(acceptsDataType(['json'], 'json')).toBe(true);
    expect(acceptsDataType(['base64'], 'base64url')).toBe(true);
    expect(acceptsDataType(['base64url'], 'base64')).toBe(false);
    expect(acceptsDataType([], 'json')).toBe(false);
    expect(acceptsDataType(undefined, 'json')).toBe(false);
  });
});

describe('suggestToolsForInput', () => {
  const tools = [
    { id: 'builtin:json-formatter', acceptedDataTypes: ['json'] as const },
    { id: 'builtin:jwt-decoder', acceptedDataTypes: ['jwt', 'base64url'] as const },
    { id: 'builtin:base64-converter', acceptedDataTypes: ['text', 'base64', 'base64url'] as const },
    { id: 'builtin:uuid-generator', acceptedDataTypes: undefined },
  ];

  it('suggests the JSON tool for JSON input', () => {
    const out = suggestToolsForInput('{"a":1}', tools);
    expect(out.map((s) => s.toolId)).toContain('builtin:json-formatter');
  });

  it('suggests the JWT tool first for a JWT', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    const out = suggestToolsForInput(jwt, tools);
    expect(out[0].toolId).toBe('builtin:jwt-decoder');
  });

  it('matches a base64 tool on base64url input via acceptance widening', () => {
    const out = suggestToolsForInput('aGVsbG8td29ybGQ_', tools);
    expect(out.map((s) => s.toolId)).toContain('builtin:base64-converter');
  });

  it('returns no suggestions for plain prose', () => {
    expect(suggestToolsForInput('hello there friend', tools)).toEqual([]);
  });
});
