import { describe, expect, it } from 'vitest';

import { matchesWholePattern } from './parameter-rules';

describe('matchesWholePattern', () => {
  it('matchesWholePattern_completeMatch_returnsTrue', () => {
    // GIVEN
    const value = 'ABC-12';
    const pattern = '[A-Z]{3}-[0-9]+';

    // WHEN
    const matches = matchesWholePattern(value, pattern);

    // THEN
    expect(matches).toBe(true);
  });

  it('matchesWholePattern_partialMatch_returnsFalse', () => {
    // GIVEN
    const prefixExtra = 'xABC-12';
    const suffixExtra = 'ABC-12x';
    const pattern = '[A-Z]{3}-[0-9]+';

    // WHEN / THEN
    expect(matchesWholePattern(prefixExtra, pattern)).toBe(false);
    expect(matchesWholePattern(suffixExtra, pattern)).toBe(false);
  });

  it('matchesWholePattern_alternativesInsideWholeMatch_matchesProperly', () => {
    // GIVEN
    const pattern = 'a|b';

    // WHEN / THEN
    expect(matchesWholePattern('b', pattern)).toBe(true);
    expect(matchesWholePattern('ab', pattern)).toBe(false);
  });

  it('matchesWholePattern_invalidPatternOrEmpty_returnsFalse', () => {
    // GIVEN
    const invalidPattern = '[a-';

    // WHEN / THEN
    expect(matchesWholePattern('abc', invalidPattern)).toBe(false);
    expect(matchesWholePattern('abc', '')).toBe(false);
    expect(matchesWholePattern(null, 'abc')).toBe(false);
  });
});
