import { describe, expect, it } from 'vitest';

import { activeFilters, isDiscoveryState, statusOfQuery } from './feed-filters';
import { FeedQuery } from './feed-view';

const DEFAULTS: FeedQuery = { tab: 'recent', q: '', tag: '', page: 0, size: 20 };

describe('statusOfQuery', () => {
  it('reads both sorts as «all» and every other tab as its own status', () => {
    expect(statusOfQuery({ ...DEFAULTS, tab: 'recent' })).toBe('all');
    expect(statusOfQuery({ ...DEFAULTS, tab: 'popular' })).toBe('all');
    expect(statusOfQuery({ ...DEFAULTS, tab: 'unanswered' })).toBe('unanswered');
    expect(statusOfQuery({ ...DEFAULTS, tab: 'resolutions' })).toBe('resolutions');
  });
});

describe('activeFilters', () => {
  it('is empty for the default state', () => {
    expect(activeFilters(DEFAULTS)).toEqual([]);
  });

  it('lists the search, the tag and the status in that order', () => {
    expect(activeFilters({ ...DEFAULTS, q: 'jpa', tag: 'auth', tab: 'featured' })).toEqual([
      { kind: 'q', value: 'jpa' },
      { kind: 'tag', value: 'auth' },
      { kind: 'status', value: 'featured' },
    ]);
  });

  it('does not count the sort as a filter', () => {
    expect(activeFilters({ ...DEFAULTS, tab: 'popular' })).toEqual([]);
  });
});

describe('isDiscoveryState', () => {
  it('shows the discovery sections with no filter, whichever sort', () => {
    expect(isDiscoveryState(DEFAULTS, false)).toBe(true);
    expect(isDiscoveryState({ ...DEFAULTS, tab: 'popular' }, false)).toBe(true);
  });

  it.each([
    ['a search', { ...DEFAULTS, q: 'jpa' }],
    ['a tag', { ...DEFAULTS, tag: 'auth' }],
    ['a status', { ...DEFAULTS, tab: 'unanswered' as const }],
  ])('gives way to the results with %s', (_name, query) => {
    expect(isDiscoveryState(query, false)).toBe(false);
  });

  it('gives way to the results when the person asked for the full list', () => {
    expect(isDiscoveryState(DEFAULTS, true)).toBe(false);
  });
});
