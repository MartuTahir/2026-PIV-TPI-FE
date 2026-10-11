import { afterEach, describe, expect, it } from 'vitest';

import { readStoredLang, storeLang } from './lang-preference';

describe('lang preference', () => {
  afterEach(() => localStorage.clear());

  it('returns null when nothing is stored', () => {
    expect(readStoredLang()).toBeNull();
  });

  it('round-trips a supported language', () => {
    storeLang('en');
    expect(readStoredLang()).toBe('en');
  });

  it('ignores unsupported stored values', () => {
    localStorage.setItem('tpi.lang', 'fr');
    expect(readStoredLang()).toBeNull();
  });
});
