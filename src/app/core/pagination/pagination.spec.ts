import { beforeEach, describe, expect, it } from 'vitest';

import {
  MAX_PAGE_SIZE,
  PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  fromUrlPage,
  lastPageIndex,
  pageState,
  parsePageSize,
  persistPageSize,
  persistedPageSize,
  readPersistedPageSize,
  toSpringPage,
  toUrlPage,
  type PageSizeKind,
  type SpringPagedModel,
} from './pagination';

describe('PAGE_SIZE_OPTIONS', () => {
  const kinds = Object.keys(PAGE_SIZE) as PageSizeKind[];

  it('has one option set per layout', () => {
    expect(Object.keys(PAGE_SIZE_OPTIONS).sort()).toEqual([...kinds].sort());
  });

  it.each(kinds)('starts the %s options with its default size', kind => {
    expect(PAGE_SIZE_OPTIONS[kind][0]).toBe(PAGE_SIZE[kind]);
  });

  it.each(kinds)('never lets %s go above MAX_PAGE_SIZE', kind => {
    expect(Math.max(...PAGE_SIZE_OPTIONS[kind])).toBeLessThanOrEqual(MAX_PAGE_SIZE);
  });

  it.each(kinds)('lists the %s options in ascending order', kind => {
    const options = PAGE_SIZE_OPTIONS[kind];
    expect([...options].sort((a, b) => a - b)).toEqual(options);
  });
});

describe('lastPageIndex', () => {
  it('is the zero-based index of the last page', () => {
    expect(lastPageIndex(25, 10)).toBe(2);
    expect(lastPageIndex(20, 10)).toBe(1);
    expect(lastPageIndex(1, 10)).toBe(0);
  });

  it('is 0 when there are no items or the size is not valid', () => {
    expect(lastPageIndex(0, 10)).toBe(0);
    expect(lastPageIndex(-3, 10)).toBe(0);
    expect(lastPageIndex(25, 0)).toBe(0);
    expect(lastPageIndex(Number.NaN, 10)).toBe(0);
  });
});

describe('URL page', () => {
  it('shows the zero-based page one-based', () => {
    expect(toUrlPage(0)).toBe(1);
    expect(toUrlPage(4)).toBe(5);
  });

  it('reads the one-based query parameter as a zero-based page', () => {
    expect(fromUrlPage('1')).toBe(0);
    expect(fromUrlPage('3')).toBe(2);
    expect(fromUrlPage(3)).toBe(2);
  });

  it('falls back to the first page for a missing or invalid value', () => {
    for (const raw of [
      null,
      undefined,
      '',
      '   ',
      'abc',
      '3abc',
      '2.5',
      '0',
      '-2',
      0,
      -1,
      1.5,
      2.5,
      Number.NaN,
    ]) {
      expect(fromUrlPage(raw)).toBe(0);
    }
  });

  it('round-trips', () => {
    expect(fromUrlPage(String(toUrlPage(7)))).toBe(7);
  });
});

describe('toSpringPage', () => {
  it('flattens a nested PagedModel', () => {
    const model: SpringPagedModel<string> = {
      content: ['a', 'b'],
      page: { number: 1, size: 2, totalElements: 5, totalPages: 3 },
    };

    expect(toSpringPage(model)).toEqual({
      content: ['a', 'b'],
      page: 1,
      size: 2,
      totalElements: 5,
      totalPages: 3,
    });
  });
});

describe('pageState', () => {
  it('starts on the first page with the list size', () => {
    const state = pageState();

    expect(state.page()).toBe(0);
    expect(state.size()).toBe(PAGE_SIZE.list);
  });

  it('takes the initial size, e.g. the cards one', () => {
    expect(pageState(PAGE_SIZE.cards).size()).toBe(12);
  });

  it('goes back to the first page on reset and when the size changes', () => {
    const state = pageState();
    state.page.set(3);
    state.reset();
    expect(state.page()).toBe(0);

    state.page.set(3);
    state.setSize(20);
    expect(state.size()).toBe(20);
    expect(state.page()).toBe(0);
  });

  it('pulls the page back to the last existing one', () => {
    const state = pageState(10);
    state.page.set(4);

    state.clampTo(25);

    expect(state.page()).toBe(2);
  });

  it('keeps a page that still exists and handles an empty list', () => {
    const state = pageState(10);
    state.page.set(1);
    state.clampTo(25);
    expect(state.page()).toBe(1);

    state.clampTo(0);
    expect(state.page()).toBe(0);
  });
});

describe('parsePageSize', () => {
  it.each([[35], ['35'], [1], [MAX_PAGE_SIZE], [' 7 ']])('accepts %s', raw => {
    expect(parsePageSize(raw, 10)).toBe(Number(raw));
  });

  it.each([[0], [MAX_PAGE_SIZE + 1], [-5], [2.5], ['abc'], [''], [null], [undefined], [NaN]])(
    'falls back for %s',
    raw => {
      expect(parsePageSize(raw, 10)).toBe(10);
    },
  );
});

describe('persistedPageSize', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts with the fallback when nothing is stored and persists changes across reloads', () => {
    const firstVisit = persistedPageSize(PAGE_SIZE.cards, 'marketplace.catalog.cards');
    expect(firstVisit()).toBe(12);

    firstVisit.set(24);
    expect(firstVisit()).toBe(24);
    expect(readPersistedPageSize(PAGE_SIZE.cards, 'marketplace.catalog.cards')).toBe(24);

    // Simulate F5 reload: a new signal instance reads the stored 24
    const afterReload = persistedPageSize(PAGE_SIZE.cards, 'marketplace.catalog.cards');
    expect(afterReload()).toBe(24);
  });

  it('supports custom typed amounts up to MAX_PAGE_SIZE and ignores invalid values', () => {
    persistPageSize(37, PAGE_SIZE.list, 'custom.table');
    expect(readPersistedPageSize(PAGE_SIZE.list, 'custom.table')).toBe(37);

    localStorage.setItem('tpi.pageSize.custom.table', '999');
    expect(readPersistedPageSize(PAGE_SIZE.list, 'custom.table')).toBe(10);
  });
});
