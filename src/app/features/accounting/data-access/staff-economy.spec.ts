import { describe, expect, it } from 'vitest';

import {
  economyWindow,
  matchingStudentIds,
  periodDays,
  purchaseLookups,
  toStaffMovements,
  withoutIds,
  type BackendStaffMovement,
} from './staff-economy';

const coinsRow = (
  over: Partial<NonNullable<BackendStaffMovement['coins']>>,
): BackendStaffMovement => ({
  resource: 'COINS',
  studentId: 's1',
  coins: {
    id: 'c1',
    amount: 150,
    balanceAfter: 1180,
    movementType: 'CHALLENGE_CREDIT',
    sourceReferenceId: 'attempt-1',
    description: 'Coin hold 3cd62bbc confirmed',
    createdDatetime: '2026-10-08T21:47:00Z',
    reversionOfId: null,
    reversedByEntryId: null,
    ...over,
  },
  lives: null,
  item: null,
  requestedByRole: null,
});

describe('toStaffMovements', () => {
  it('reads a challenge credit without its internal free text', () => {
    const [row] = toStaffMovements([coinsRow({})]);
    expect(row).toMatchObject({
      id: 'coins-c1',
      amount: 150,
      after: 1180,
      attemptId: 'attempt-1',
      outcome: 'approved',
      orderRef: null,
      reason: null,
    });
    expect(row.chip.label).toBe('challenge');
  });

  it('shows the reason and the requester only in a reversal, and links both ends', () => {
    const reversal = {
      ...coinsRow({
        movementType: 'COINS_REVERSAL',
        description: ' Entrega duplicada ',
        reversionOfId: 'c0',
      }),
      requestedByRole: 'PROFESSOR',
    };
    const [row] = toStaffMovements([reversal]);
    expect(row).toMatchObject({
      reason: 'Entrega duplicada',
      requestedByRole: 'PROFESSOR',
      reverts: 'coins-c0',
      reversedBy: null,
    });
    expect(row.chip).toEqual({ label: 'reversal', tone: 'neutral' });
  });

  it('keeps the order only of a direct purchase, the one Mercado can name', () => {
    const [direct, auction] = toStaffMovements([
      coinsRow({ movementType: 'DIRECT_PURCHASE_DEBIT', sourceReferenceId: 'order-1' }),
      coinsRow({ id: 'c2', movementType: 'AUCTION_WIN_DEBIT', sourceReferenceId: 'order-2' }),
    ]);
    expect(direct).toMatchObject({ orderRef: 'order-1', attemptId: null });
    expect(auction).toMatchObject({ orderRef: null, attemptId: null });
  });

  it('marks a reversed movement and survives a type the front does not know yet', () => {
    const unknown = coinsRow({ reversedByEntryId: 'c9' });
    (unknown.coins as unknown as { movementType: string }).movementType = 'BRAND_NEW';
    const [row] = toStaffMovements([unknown]);
    expect(row.reversedBy).toBe('coins-c9');
    expect(row.titleKey).toBe('accounting.movements.kinds.otherCoins');
    expect(row.chip.label).toBe('coins');
  });

  it('reads an item movement with its signed amount, its sprite, its charges and the attempt', () => {
    const [row] = toStaffMovements([
      {
        resource: 'ITEMS',
        studentId: 's1',
        coins: null,
        lives: null,
        requestedByRole: null,
        item: {
          id: 'i1',
          itemInstanceId: 'x',
          itemName: 'Escudo',
          itemType: 'SHIELD',
          movementType: 'RESOLVED',
          remainingUsesAfter: 0,
          maxCharges: 2,
          challengeId: 'attempt-9',
          orderId: 'o',
          createdDatetime: '2026-10-12T13:15:00Z',
        },
      },
    ]);
    expect(row).toMatchObject({
      amount: -1,
      item: { unit: 'use', art: { kind: 'shield' } },
      itemName: 'Escudo',
      attemptId: 'attempt-9',
      charges: { left: 0, max: 2 },
      titleKey: 'accounting.staffEconomy.itemTitle.RESOLVED',
    });
  });

  it('drops a row without the entry of its resource', () => {
    expect(toStaffMovements([{ ...coinsRow({}), coins: null }])).toEqual([]);
  });
});

describe('withoutIds', () => {
  const id = '3cd62bbc-1f2a-4b3c-8d4e-5f6a7b8c9d0e';

  it('keeps a text with no id as it is', () => {
    expect(withoutIds(' Entrega duplicada ')).toBe('Entrega duplicada');
  });

  it('takes the id out of a text and keeps the rest', () => {
    expect(withoutIds(`Entrega ${id.toUpperCase()} duplicada`)).toBe('Entrega … duplicada');
    expect(withoutIds('hold 3cd62bbc1f2a4b3c8d4e5f6a7b8c9d0e')).toBe('hold …');
  });

  it('reads as missing when only an id is left, or nothing', () => {
    expect(withoutIds(id)).toBeNull();
    expect(withoutIds(`${id}: ${id}`)).toBeNull();
    expect(withoutIds('  ')).toBeNull();
    expect(withoutIds(null)).toBeNull();
  });

  it('does not take a file number or a date for an id', () => {
    expect(withoutIds('45678')).toBe('45678');
    expect(withoutIds('Revertido el 2026-10-08')).toBe('Revertido el 2026-10-08');
  });
});

describe('matchingStudentIds', () => {
  const roster = [
    { userId: 'a', name: 'José Pérez', studentNumber: '45678' },
    { userId: 'b', name: 'Ana Gómez', studentNumber: null },
  ];

  it('does not filter without a term', () => {
    expect(matchingStudentIds(roster, '  ')).toBeUndefined();
  });

  it('finds by name ignoring accents and by file number', () => {
    expect(matchingStudentIds(roster, 'perez')).toEqual(['a']);
    expect(matchingStudentIds(roster, '456')).toEqual(['a']);
    expect(matchingStudentIds(roster, 'nadie')).toEqual([]);
  });

  it('never asks for more students than the endpoint takes', () => {
    const many = Array.from({ length: 150 }, (_, i) => ({
      userId: `u${i}`,
      name: 'Ana',
      studentNumber: null,
    }));
    expect(matchingStudentIds(many, 'ana')).toHaveLength(100);
  });
});

describe('economyWindow', () => {
  it('includes both days: "to" is the start of the next one', () => {
    expect(economyWindow('2026-10-01', '2026-10-31')).toEqual({
      from: '2026-10-01T00:00:00-03:00',
      to: '2026-11-01T00:00:00-03:00',
    });
  });

  it('leaves an unset or partial day open and rejects an inverted range', () => {
    expect(economyWindow('', '')).toEqual({});
    expect(economyWindow('0002-01-01', '')).toEqual({});
    expect(economyWindow('2026-10-02', '2026-10-01')).toBeNull();
  });
});

describe('periodDays', () => {
  // A Wednesday in Argentina.
  const now = new Date('2026-10-14T15:00:00Z');

  it('starts the month on the 1st and the week on Monday', () => {
    expect(periodDays('month', now)).toEqual({ from: '2026-10-01', to: '2026-10-14' });
    expect(periodDays('week', now)).toEqual({ from: '2026-10-12', to: '2026-10-14' });
  });

  it('counts a Sunday in the week that started the Monday before', () => {
    expect(periodDays('week', new Date('2026-10-18T15:00:00Z')).from).toBe('2026-10-12');
  });

  it('still counts the previous day in Argentina when it is past midnight in UTC', () => {
    expect(periodDays('month', new Date('2026-11-01T01:00:00Z'))).toEqual({
      from: '2026-10-01',
      to: '2026-10-31',
    });
  });

  it('leaves the whole course open', () => {
    expect(periodDays('course', now)).toEqual({ from: '', to: '' });
  });
});

describe('purchaseLookups', () => {
  it('asks once per student, a day wider each way, and only for direct purchases', () => {
    const rows = toStaffMovements([
      coinsRow({
        movementType: 'DIRECT_PURCHASE_DEBIT',
        sourceReferenceId: 'o1',
        createdDatetime: '2026-10-12T15:00:00Z',
      }),
      coinsRow({
        id: 'c2',
        movementType: 'DIRECT_PURCHASE_DEBIT',
        sourceReferenceId: 'o2',
        createdDatetime: '2026-10-10T15:00:00Z',
      }),
      coinsRow({ id: 'c3' }),
    ]);
    expect(purchaseLookups(rows)).toEqual([
      { studentId: 's1', from: '2026-10-09', to: '2026-10-13' },
    ]);
  });
});
