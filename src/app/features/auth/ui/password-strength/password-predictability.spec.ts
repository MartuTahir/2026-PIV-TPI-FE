import { describe, expect, it } from 'vitest';

import { findPredictablePattern } from './password-predictability';

describe('findPredictablePattern', () => {
  it.each([
    ['Juan123456789', 'sequence'],
    ['Abcdef1234Zq', 'sequence'],
    ['Hola9876543210', 'sequence'],
    ['Password123456', 'sequence'],
    ['Juan11111111', 'repeat'],
    ['Qwertyuiop12', 'keyboard'],
    ['asdfghjkl;Aa1', 'keyboard'],
  ])('flags %s as %s', (password, reason) => {
    expect(findPredictablePattern(password)).toBe(reason);
  });

  it.each([
    'Tr0ub4dor&3xK9',
    'correct-Horse-battery',
    'Zq9!kP2x7LmN',
    // a pattern is fine when most of the password is not made of it
    'MaximilianoPerez1234',
    // three in a row is not a sequence
    'Kv83mXp2Wq71',
    '',
  ])('accepts %s', password => {
    expect(findPredictablePattern(password)).toBeNull();
  });

  it('does not mix letters and digits in one sequence', () => {
    expect(findPredictablePattern('Xk8!d9e0fQz2')).toBeNull();
  });
});
