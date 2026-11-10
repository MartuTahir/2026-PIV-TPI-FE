// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_PAGE_SIZE_STORAGE_KEY } from '../utils/persisted-page-size.util';
import {
  PAGE_SIZE,
  fromUrlPage,
  lastPageIndex,
  pageState,
  toSpringPage,
  toUrlPage,
  type SpringPagedModel,
} from './pagination';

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
  beforeEach(() => {
    localStorage.removeItem(DEFAULT_PAGE_SIZE_STORAGE_KEY);
  });

  afterEach(() => {
    localStorage.removeItem(DEFAULT_PAGE_SIZE_STORAGE_KEY);
  });

  it('starts on the first page with the list size', () => {
    const state = pageState();

    expect(state.page()).toBe(0);
    expect(state.size()).toBe(PAGE_SIZE.list);
  });

  it('uses the configured default page size when available', () => {
    localStorage.setItem(DEFAULT_PAGE_SIZE_STORAGE_KEY, '25');
    const state = pageState();

    expect(state.size()).toBe(25);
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
