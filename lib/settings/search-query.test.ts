import { parseSearchQuery } from './search-query';

describe('parseSearchQuery', () => {
  it('returns plain text untouched with no filters', () => {
    expect(parseSearchQuery('proxy timeout')).toEqual({
      text: 'proxy timeout',
      modified: false,
      tags: [],
      sections: [],
      hasFilters: false,
    });
  });

  it('parses @modified', () => {
    const parsed = parseSearchQuery('@modified');
    expect(parsed.modified).toBe(true);
    expect(parsed.text).toBe('');
    expect(parsed.hasFilters).toBe(true);
  });

  it('parses @modified combined with residual text', () => {
    const parsed = parseSearchQuery('@modified proxy');
    expect(parsed.modified).toBe(true);
    expect(parsed.text).toBe('proxy');
  });

  it('parses @advanced as a tag alias', () => {
    const parsed = parseSearchQuery('@advanced');
    expect(parsed.tags).toEqual(['advanced']);
    expect(parsed.hasFilters).toBe(true);
  });

  it('parses @tag:<tag> for known tags', () => {
    expect(parseSearchQuery('@tag:experimental').tags).toEqual(['experimental']);
    expect(parseSearchQuery('@tag:desktop').tags).toEqual(['desktop']);
    expect(parseSearchQuery('@tag:advanced').tags).toEqual(['advanced']);
  });

  it('accumulates multiple tag filters', () => {
    const parsed = parseSearchQuery('@tag:advanced @tag:desktop');
    expect(parsed.tags).toEqual(['advanced', 'desktop']);
  });

  it('parses @section:<id> for known sections', () => {
    const parsed = parseSearchQuery('@section:network timeout');
    expect(parsed.sections).toEqual(['network']);
    expect(parsed.text).toBe('timeout');
  });

  it('is case-insensitive for tokens', () => {
    const parsed = parseSearchQuery('@MODIFIED @Section:Network');
    expect(parsed.modified).toBe(true);
    expect(parsed.sections).toEqual(['network']);
  });

  it('leaves unknown @tokens in the text so nothing is silently filtered', () => {
    expect(parseSearchQuery('@bogus proxy').text).toBe('@bogus proxy');
    expect(parseSearchQuery('@bogus proxy').hasFilters).toBe(false);
    expect(parseSearchQuery('@tag:nope').text).toBe('@tag:nope');
    expect(parseSearchQuery('@section:nope').text).toBe('@section:nope');
  });

  it('deduplicates repeated filters', () => {
    const parsed = parseSearchQuery('@tag:advanced @advanced @section:network @section:network');
    expect(parsed.tags).toEqual(['advanced']);
    expect(parsed.sections).toEqual(['network']);
  });

  it('normalizes whitespace in the residual text', () => {
    expect(parseSearchQuery('  @modified   http   proxy  ').text).toBe('http proxy');
  });

  it('treats an email-like string as plain text', () => {
    expect(parseSearchQuery('user@example.com')).toEqual({
      text: 'user@example.com',
      modified: false,
      tags: [],
      sections: [],
      hasFilters: false,
    });
  });
});
