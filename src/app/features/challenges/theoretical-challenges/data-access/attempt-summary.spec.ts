import { describe, expect, it } from 'vitest';

import type {
  BackendItemMovement,
  BackendLivesMovement,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';

import {
  durationParts,
  inferLifeOutcome,
  motorItemsOf,
  recapItems,
  usedItemsOf,
  verdictOf,
} from './attempt-summary';
import type { UsedItem } from './attempt-summary';

const ATTEMPT = '00000000-0000-4000-8000-000000000001';

const life = (
  sourceReferenceId: string | null,
  quantity: number,
  movementType: BackendLivesMovement['movementType'] = 'CHALLENGE_DEDUCT',
): BackendLivesMovement => ({
  id: `life-${sourceReferenceId}-${movementType}`,
  quantity,
  livesAfter: 2,
  movementType,
  sourceReferenceId,
  description: null,
  createdDatetime: '2026-10-27T10:00:00Z',
  reversionOfId: null,
  reversedByEntryId: null,
});

const itemMovement = (overrides: Partial<BackendItemMovement> = {}): BackendItemMovement => ({
  id: 'm-1',
  itemInstanceId: 'inst-1',
  itemName: 'Escudo de roble',
  itemType: 'SHIELD',
  movementType: 'RESOLVED',
  remainingUsesAfter: 0,
  maxCharges: 1,
  challengeId: ATTEMPT,
  orderId: 'order-1',
  createdDatetime: '2026-10-27T10:00:00Z',
  ...overrides,
});

const shield: UsedItem = {
  instanceId: 'inst-1',
  type: 'SHIELD',
  name: 'Escudo de roble',
  maxCharges: 1,
  remainingUses: 0,
  outcome: 'consumed',
};

describe('verdictOf', () => {
  it('maps PASSED and FAILED to the verdict', () => {
    expect(verdictOf('PASSED')).toBe('passed');
    expect(verdictOf('FAILED')).toBe('failed');
  });

  it('gives no verdict while the correction is pending or Motor says nothing', () => {
    expect(verdictOf('PENDING')).toBeNull();
    expect(verdictOf(null)).toBeNull();
    expect(verdictOf(undefined)).toBeNull();
  });
});

describe('usedItemsOf', () => {
  it('lists a resolved item of the attempt as consumed when no charge is left', () => {
    expect(usedItemsOf([itemMovement()], ATTEMPT)).toEqual([shield]);
  });

  it('tells an item that only lost a charge from one that was consumed', () => {
    const [item] = usedItemsOf(
      [itemMovement({ remainingUsesAfter: 2, maxCharges: 3, itemType: 'BOOST_XP' })],
      ATTEMPT,
    );

    expect(item?.outcome).toBe('charge');
    expect(item?.remainingUses).toBe(2);
  });

  it('ignores movements of other attempts and kinds that are not a use', () => {
    const items = usedItemsOf(
      [
        itemMovement({ challengeId: 'another-attempt' }),
        itemMovement({ id: 'm-2', itemInstanceId: 'inst-2', movementType: 'ACQUIRED' }),
        itemMovement({ id: 'm-3', itemInstanceId: 'inst-3', challengeId: null }),
      ],
      ATTEMPT,
    );

    expect(items).toEqual([]);
  });

  it('keeps the newest entry of an instance used twice', () => {
    const items = usedItemsOf(
      [
        itemMovement({ id: 'new', remainingUsesAfter: 1, maxCharges: 3 }),
        itemMovement({ id: 'old', remainingUsesAfter: 2, maxCharges: 3 }),
      ],
      ATTEMPT,
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.remainingUses).toBe(1);
  });
});

describe('inferLifeOutcome', () => {
  it('reads a life lost from the deduction in the ledger', () => {
    expect(inferLifeOutcome('failed', [life(ATTEMPT, -1)], false, ATTEMPT)).toBe('lost');
  });

  it('reads the shield as the protection when a failed attempt consumed one and lost no life', () => {
    expect(inferLifeOutcome('failed', [], true, ATTEMPT)).toBe('shielded');
  });

  it('prefers the ledger: a life lost wins even if a shield was consumed', () => {
    expect(inferLifeOutcome('failed', [life(ATTEMPT, -1)], true, ATTEMPT)).toBe('lost');
  });

  it('never says "no life at stake": a failed attempt with no trace stays unknown', () => {
    expect(inferLifeOutcome('failed', [], false, ATTEMPT)).toBe('unknown');
  });

  it('leaves the lives unchanged for a passed attempt', () => {
    expect(inferLifeOutcome('passed', [], true, ATTEMPT)).toBe('unchanged');
  });

  it('ignores the deductions of other attempts', () => {
    expect(inferLifeOutcome('failed', [life('other', -1)], false, ATTEMPT)).toBe('unknown');
  });

  it('does not count a deduction the professor reversed', () => {
    const reversed = [life(ATTEMPT, -1), life(ATTEMPT, 1, 'LIFE_REVERSAL')];

    expect(inferLifeOutcome('failed', reversed, false, ATTEMPT)).toBe('unknown');
  });

  it('says nothing without a verdict and without a deduction', () => {
    expect(inferLifeOutcome(null, [], false, ATTEMPT)).toBe('unknown');
  });
});

describe('motorItemsOf', () => {
  it('reads the consumed items and whether one absorbed the failure', () => {
    expect(
      motorItemsOf({
        reservedItems: [
          { itemInstanceId: 'inst-1', itemEffect: 'ABSORB_FAILURE' },
          { itemInstanceId: 'inst-2', itemEffect: 'XP_BOOST' },
        ],
        consumedItemIds: ['inst-2'],
      }),
    ).toEqual({ consumedIds: ['inst-2'], absorbedFailure: false });

    expect(
      motorItemsOf({
        reservedItems: [{ itemInstanceId: 'inst-1', itemEffect: 'ABSORB_FAILURE' }],
        consumedItemIds: ['inst-1'],
      }),
    ).toEqual({ consumedIds: ['inst-1'], absorbedFailure: true });
  });

  it('answers null on a Motor that does not report items yet', () => {
    expect(motorItemsOf({})).toBeNull();
    expect(motorItemsOf({ reservedItems: null, consumedItemIds: null })).toBeNull();
  });
});

describe('recapItems', () => {
  const boost: UsedItem = { ...shield, instanceId: 'inst-2', type: 'BOOST_XP' };

  it('keeps the ledger reading when Motor does not report items', () => {
    expect(recapItems([shield, boost], null)).toEqual([shield, boost]);
  });

  it('lists only what Motor says was consumed, with the ledger detail', () => {
    expect(
      recapItems([shield, boost], { consumedIds: [boost.instanceId], absorbedFailure: false }),
    ).toEqual([boost]);
  });

  it('answers null while a consumed item is not in the item ledger yet', () => {
    expect(recapItems([], { consumedIds: ['inst-9'], absorbedFailure: false })).toBeNull();
  });
});

describe('durationParts', () => {
  it('splits seconds into hours, minutes and seconds', () => {
    expect(durationParts(3725)).toEqual({ hours: 1, minutes: 2, seconds: 5 });
    expect(durationParts(45)).toEqual({ hours: 0, minutes: 0, seconds: 45 });
  });

  it('returns null for a missing or negative duration', () => {
    expect(durationParts(null)).toBeNull();
    expect(durationParts(undefined)).toBeNull();
    expect(durationParts(-3)).toBeNull();
  });
});
