import { describe, expect, it } from 'vitest';

import { livesCapOf } from './lives-cap';

const life = (livesGranted?: number | null): Parameters<typeof livesCapOf>[0] => ({
  itemType: 'LIFE',
  configuration: { livesGranted },
});

describe('livesCapOf', () => {
  it('never caps offers that are not lives or when the account is not loaded', () => {
    expect(livesCapOf({ itemType: 'BOOSTER' }, { currentLives: 3, maxLives: 3 })).toEqual({
      maxReached: false,
      partial: null,
    });
    expect(livesCapOf(life(1), undefined)).toEqual({ maxReached: false, partial: null });
    expect(livesCapOf(undefined, { currentLives: 3, maxLives: 3 }).maxReached).toBe(false);
  });

  it('blocks a life offer once the student has the maximum lives', () => {
    expect(livesCapOf(life(1), { currentLives: 3, maxLives: 3 })).toEqual({
      maxReached: true,
      partial: null,
    });
  });

  it('reports the lives actually credited when the offer grants more than fit', () => {
    expect(livesCapOf(life(3), { currentLives: 1, maxLives: 3 }).partial).toBe(2);
    expect(livesCapOf(life(2), { currentLives: 1, maxLives: 3 }).partial).toBeNull();
    expect(livesCapOf(life(null), { currentLives: 2, maxLives: 3 }).partial).toBeNull();
  });
});
