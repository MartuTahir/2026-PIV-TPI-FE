import { describe, expect, it } from 'vitest';

import { BackendItemMovement } from '../../accounting/data-access/accounting-http/backend-accounting.dto';
import { consumedItemsFromLedger } from './consumed-item-ledger';

function movement(
  id: string,
  movementType: BackendItemMovement['movementType'],
  chargeSpent?: boolean,
): BackendItemMovement {
  return {
    id: `${id}-${movementType}`,
    itemInstanceId: id,
    itemName: id,
    itemType: 'BOOST_XP',
    movementType,
    chargeSpent,
    remainingUsesAfter: 0,
    maxCharges: 1,
    challengeId: 'attempt',
    orderId: 'order',
    createdDatetime: '2026-01-01',
  };
}

describe('consumedItemsFromLedger', () => {
  it('counts actual spent charges and removes restored charges, independent of Motor predictions', () => {
    const records = [
      movement('xp', 'RESOLVED', true),
      movement('shield', 'RESOLVED', false),
      movement('restored', 'RESOLVED', true),
      movement('restored', 'CHARGE_RESTORED', false),
      movement('coin', 'RECTIFICATION_SPENT', true),
      { ...movement('other', 'RESOLVED', true), challengeId: 'different' },
    ];
    expect(consumedItemsFromLedger(records, 'attempt').map(item => item.itemInstanceId)).toEqual([
      'xp',
      'coin',
    ]);
  });
  it('accepts the pre-extension endpoint, which only exposes spent RESOLVED entries', () => {
    expect(consumedItemsFromLedger([movement('legacy', 'RESOLVED')], 'attempt')).toHaveLength(1);
  });
});
