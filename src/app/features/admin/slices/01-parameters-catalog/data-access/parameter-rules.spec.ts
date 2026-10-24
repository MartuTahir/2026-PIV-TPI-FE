import { describe, expect, it } from 'vitest';

import {
  isNonNegativeInteger,
  isValidRegex,
  jsonListLength,
  matchesWholePattern,
} from './parameter-rules';

describe('isNonNegativeInteger', () => {
  it('accepts digits only, zero included', () => {
    expect(isNonNegativeInteger('0')).toBe(true);
    expect(isNonNegativeInteger('12')).toBe(true);
  });

  it('refuses negatives, decimals, signs, spaces and empty text', () => {
    for (const raw of ['-1', '1.5', '+3', ' 4', '1e3', '']) {
      expect(isNonNegativeInteger(raw), raw).toBe(false);
    }
  });
});

describe('isValidRegex', () => {
  it('accepts a well formed expression', () => {
    expect(isValidRegex('[A-Z]{3}-[0-9]+')).toBe(true);
  });

  it('refuses an expression that does not compile', () => {
    expect(isValidRegex('[A-Z')).toBe(false);
    expect(isValidRegex('(abc')).toBe(false);
  });
});

describe('matchesWholePattern', () => {
  it('requires the whole text to match, as Java matches does', () => {
    expect(matchesWholePattern('ABC-12', '[A-Z]{3}-[0-9]+')).toBe(true);
    expect(matchesWholePattern('xABC-12', '[A-Z]{3}-[0-9]+')).toBe(false);
    expect(matchesWholePattern('ABC-12x', '[A-Z]{3}-[0-9]+')).toBe(false);
  });

  it('keeps alternatives inside the whole match', () => {
    expect(matchesWholePattern('b', 'a|b')).toBe(true);
    expect(matchesWholePattern('ab', 'a|b')).toBe(false);
  });

  it('does not match when the pattern is not valid', () => {
    expect(matchesWholePattern('abc', '[a-')).toBe(false);
  });
});

describe('jsonListLength', () => {
  it('counts the elements of a list', () => {
    expect(jsonListLength('[]')).toBe(0);
    expect(jsonListLength('["a", "b", "c"]')).toBe(3);
  });

  it('returns null when the text is not a list', () => {
    expect(jsonListLength('{"a": 1}')).toBeNull();
    expect(jsonListLength('not json')).toBeNull();
  });
});
