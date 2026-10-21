import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PREFERRED_LAYOUT_KEY,
  layoutKey,
  readAttemptLayout,
  storeAttemptLayout,
} from './attempt-layout';

describe('attempt layout (HU101)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => vi.restoreAllMocks());

  it('is one question at a time when nothing was picked', () => {
    expect(readAttemptLayout('a-1')).toBe('cards');
  });

  it('keeps the pick for the attempt and as the first one of the next', () => {
    storeAttemptLayout('a-1', 'list');

    expect(sessionStorage.getItem(layoutKey('a-1'))).toBe('list');
    expect(localStorage.getItem(PREFERRED_LAYOUT_KEY)).toBe('list');
    expect(readAttemptLayout('a-2')).toBe('list');
  });

  it("prefers the attempt's own pick over the last one used", () => {
    storeAttemptLayout('a-1', 'cards');
    localStorage.setItem(PREFERRED_LAYOUT_KEY, 'list');

    expect(readAttemptLayout('a-1')).toBe('cards');
  });

  it('ignores a value it does not know', () => {
    localStorage.setItem(PREFERRED_LAYOUT_KEY, 'grid');

    expect(readAttemptLayout('a-1')).toBe('cards');
  });

  it('is one question at a time, without failing, when the browser keeps nothing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => storeAttemptLayout('a-1', 'list')).not.toThrow();
    expect(readAttemptLayout('a-1')).toBe('cards');
  });
});
