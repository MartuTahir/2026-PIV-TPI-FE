import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  MAX_RECENT_SEARCHES,
  loadRecentSearches,
  pushRecentSearch,
  recentSearchesKey,
  saveRecentSearches,
} from './recent-searches';

describe('pushRecentSearch', () => {
  it('puts the newest term first', () => {
    expect(pushRecentSearch(['spring'], 'jpa')).toEqual(['jpa', 'spring']);
  });

  it('moves a repeated term to the front, ignoring case and extra spaces', () => {
    expect(pushRecentSearch(['jpa', 'spring boot'], '  Spring   Boot ')).toEqual([
      'Spring Boot',
      'jpa',
    ]);
  });

  it('keeps at most the cap, dropping the oldest', () => {
    const full = Array.from({ length: MAX_RECENT_SEARCHES }, (_, i) => `term ${i}`);
    const next = pushRecentSearch(full, 'fresh');
    expect(next).toHaveLength(MAX_RECENT_SEARCHES);
    expect(next[0]).toBe('fresh');
    expect(next).not.toContain(`term ${MAX_RECENT_SEARCHES - 1}`);
  });

  it('ignores terms that are too short or too long', () => {
    expect(pushRecentSearch(['jpa'], ' a ')).toEqual(['jpa']);
    expect(pushRecentSearch(['jpa'], 'x'.repeat(81))).toEqual(['jpa']);
  });
});

describe('recent searches storage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('round-trips the list under a key of the cohort', () => {
    saveRecentSearches('c-1', ['jpa', 'spring']);
    expect(localStorage.getItem(recentSearchesKey('c-1'))).toBe('["jpa","spring"]');
    expect(loadRecentSearches('c-1')).toEqual(['jpa', 'spring']);
    expect(loadRecentSearches('c-2')).toEqual([]);
  });

  it('removes the entry when the list is empty', () => {
    saveRecentSearches('c-1', ['jpa']);
    saveRecentSearches('c-1', []);
    expect(localStorage.getItem(recentSearchesKey('c-1'))).toBeNull();
  });

  it('reads a corrupt or foreign value as no searches', () => {
    localStorage.setItem(recentSearchesKey('c-1'), '{oops');
    expect(loadRecentSearches('c-1')).toEqual([]);
    localStorage.setItem(recentSearchesKey('c-1'), '{"a":1}');
    expect(loadRecentSearches('c-1')).toEqual([]);
    localStorage.setItem(recentSearchesKey('c-1'), '["jpa", 3, "JPA", "spring"]');
    expect(loadRecentSearches('c-1')).toEqual(['jpa', 'spring']);
  });

  it('never throws when the storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadRecentSearches('c-1')).toEqual([]);
    expect(() => saveRecentSearches('c-1', ['jpa'])).not.toThrow();
  });
});
