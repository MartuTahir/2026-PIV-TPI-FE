import { describe, expect, it } from 'vitest';

import type { BackendLivesMovement } from './accounting-http/backend-accounting.dto';
import { lostALife, rewardsOf } from './attempt-rewards';

function movement(
  movementType: BackendLivesMovement['movementType'],
  sourceReferenceId: string | null,
): BackendLivesMovement {
  return {
    id: `m-${movementType}-${sourceReferenceId}`,
    quantity: movementType === 'CHALLENGE_DEDUCT' ? -1 : 1,
    livesAfter: 2,
    movementType,
    sourceReferenceId,
    description: null,
    createdDatetime: '2026-10-30T07:45:54Z',
    reversionOfId: null,
    reversedByEntryId: null,
  };
}

describe('rewardsOf', () => {
  it('takes the coins and experience Motor awarded, also coins sent as text', () => {
    expect(rewardsOf({ coins: 500, experience: 250 })).toEqual({ coins: 500, experience: 250 });
    expect(rewardsOf({ coins: '500.00', experience: 0 })).toEqual({ coins: 500, experience: 0 });
  });

  it('has nothing while the correction is pending', () => {
    expect(rewardsOf(undefined)).toBeNull();
    expect(rewardsOf({ coins: null, experience: null })).toBeNull();
    expect(rewardsOf({ coins: 500, experience: null })).toBeNull();
    expect(rewardsOf({ coins: 'n/a', experience: 10 })).toBeNull();
  });
});

describe('lostALife', () => {
  it('finds the deduction of this attempt only', () => {
    expect(lostALife([movement('CHALLENGE_DEDUCT', 'att-1')], 'att-1')).toBe(true);
    expect(lostALife([movement('CHALLENGE_DEDUCT', 'att-2')], 'att-1')).toBe(false);
    expect(lostALife([movement('INITIAL_CREDIT', 'att-1')], 'att-1')).toBe(false);
    expect(lostALife(undefined, 'att-1')).toBe(false);
  });
});
