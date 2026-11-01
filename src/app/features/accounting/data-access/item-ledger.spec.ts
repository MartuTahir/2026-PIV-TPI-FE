import { describe, expect, it } from 'vitest';

import type { BackendItemMovement } from './accounting-http/backend-accounting.dto';
import { toItemLedgerEntries } from './item-ledger';

function movement(overrides: Partial<BackendItemMovement>): BackendItemMovement {
  return {
    id: 'm-1',
    itemInstanceId: 'i-1',
    itemName: 'Escudo',
    itemType: 'SHIELD',
    movementType: 'ACQUIRED',
    remainingUsesAfter: 2,
    maxCharges: 2,
    challengeId: null,
    orderId: 'o-1',
    createdDatetime: '2026-10-27T10:15:00Z',
    ...overrides,
  };
}

describe('toItemLedgerEntries', () => {
  it('reads a purchase as one more unit, with the art of the item', () => {
    expect(toItemLedgerEntries([movement({})])[0]).toEqual({
      id: 'm-1',
      kindKey: 'accounting.itemLedger.kinds.ACQUIRED',
      purchase: true,
      itemName: 'Escudo',
      art: { kind: 'shield', tier: 2 },
      amount: 1,
      unit: 'unit',
      usesLeft: 2,
      maxUses: 2,
      occurredAt: new Date('2026-10-27T10:15:00Z'),
    });
  });

  it.each([
    ['REVOKED', -1, 'unit'],
    ['RESOLVED', -1, 'use'],
    ['CHARGE_RESTORED', 1, 'use'],
    ['RECTIFICATION_SPENT', -1, 'use'],
    ['RECTIFICATION_RESTORED', 1, 'use'],
  ] as const)('counts %s as %i %s', (movementType, amount, unit) => {
    const [entry] = toItemLedgerEntries([movement({ movementType })]);
    expect(entry).toMatchObject({ amount, unit, purchase: false });
  });

  it('names a type it does not know without inventing an amount', () => {
    const [entry] = toItemLedgerEntries([
      movement({ movementType: 'NEW_TYPE' as BackendItemMovement['movementType'] }),
    ]);
    expect(entry).toMatchObject({ kindKey: 'accounting.itemLedger.kinds.other', amount: null });
  });

  it('keeps the order of the backend', () => {
    const rows = toItemLedgerEntries([movement({ id: 'new' }), movement({ id: 'old' })]);
    expect(rows.map(row => row.id)).toEqual(['new', 'old']);
  });
});
