import { describe, expect, it } from 'vitest';

import {
  applyFilter,
  joinStaffTransactions,
  toStaffMovements,
  type BackendStaffMovement,
  type FilteredMovement,
} from './staff-economy';
import {
  OPEN_AMOUNT_RANGE,
  amountRangeOf,
  amountRangeProblem,
  applyDirectionAndAmount,
  coinsAmountOf,
  parseAmountBound,
} from './staff-filters';

/** A coins row; a direct purchase carries the reference of its order, as Accounting sends it. */
const coinsRow = (
  over: Partial<NonNullable<BackendStaffMovement['coins']>>,
): BackendStaffMovement => ({
  transactionRef:
    over.movementType === 'DIRECT_PURCHASE_DEBIT' ? `order:${over.sourceReferenceId}` : null,
  resource: 'COINS',
  studentId: 's1',
  coins: {
    id: 'c1',
    amount: 150,
    balanceAfter: 1180,
    movementType: 'CHALLENGE_CREDIT',
    sourceReferenceId: 'attempt-1',
    description: null,
    createdDatetime: '2026-10-08T21:47:00Z',
    reversionOfId: null,
    reversedByEntryId: null,
    ...over,
  },
  lives: null,
  item: null,
  requestedByRole: null,
});

const itemRow = (id: string, order: string): BackendStaffMovement => ({
  transactionRef: `order:${order}`,
  resource: 'ITEMS',
  studentId: 's1',
  coins: null,
  lives: null,
  requestedByRole: null,
  item: {
    id,
    itemInstanceId: `x-${id}`,
    itemName: 'Escudo',
    itemType: 'SHIELD',
    movementType: 'ACQUIRED',
    remainingUsesAfter: 1,
    maxCharges: 1,
    challengeId: null,
    orderId: order,
    createdDatetime: '2026-10-08T21:47:01Z',
  },
});

const lifeRow: BackendStaffMovement = {
  resource: 'LIVES',
  studentId: 's1',
  coins: null,
  item: null,
  requestedByRole: null,
  lives: {
    id: 'l1',
    quantity: -1,
    livesAfter: 2,
    movementType: 'CHALLENGE_DEDUCT',
    sourceReferenceId: 'attempt-9',
    description: null,
    createdDatetime: '2026-10-09T10:00:00Z',
    reversionOfId: null,
    reversedByEntryId: null,
  },
};

/** The transactions of some rows as the list shows them, with no "Tipo" filter. */
const listed = (rows: readonly BackendStaffMovement[]): FilteredMovement[] =>
  applyFilter(joinStaffTransactions(toStaffMovements(rows)), 'all', new Set());

const ids = (items: readonly FilteredMovement[]): string[] => items.map(item => item.movement.id);

describe('coinsAmountOf', () => {
  it('takes the signed coins of a transaction', () => {
    expect(listed([coinsRow({ amount: 150 })]).map(coinsAmountOf)).toEqual([150]);
  });

  it('takes the coins head of a purchase that gave an item', () => {
    const [purchase] = listed([
      coinsRow({ movementType: 'DIRECT_PURCHASE_DEBIT', amount: -50, sourceReferenceId: 'o-1' }),
      itemRow('i1', 'o-1'),
    ]);
    expect(purchase.movement.legs?.map(leg => leg.resource)).toEqual(['items']);
    expect(coinsAmountOf(purchase)).toBe(-50);
  });

  it('is null when the transaction moved no coins', () => {
    expect(listed([itemRow('i1', 'o-9'), lifeRow]).map(coinsAmountOf)).toEqual([null, null]);
  });
});

describe('applyDirectionAndAmount', () => {
  const items = listed([
    coinsRow({ id: 'credit', amount: 150 }),
    coinsRow({
      id: 'debit',
      movementType: 'DIRECT_PURCHASE_DEBIT',
      amount: -50,
      sourceReferenceId: 'o-1',
    }),
    itemRow('i1', 'o-1'),
    // A reversal of a credit takes the coins back: it is a debit.
    coinsRow({
      id: 'reversal',
      movementType: 'COINS_REVERSAL',
      amount: -150,
      sourceReferenceId: 'attempt-2',
    }),
    itemRow('lonely', 'o-9'),
    lifeRow,
  ]);

  it('keeps everything without a direction or a range', () => {
    expect(applyDirectionAndAmount(items, 'all', OPEN_AMOUNT_RANGE)).toEqual(items);
  });

  it('keeps the credits or the debits by the sign of the coins', () => {
    expect(ids(applyDirectionAndAmount(items, 'credit', OPEN_AMOUNT_RANGE))).toEqual([
      'coins-credit',
    ]);
    expect(ids(applyDirectionAndAmount(items, 'debit', OPEN_AMOUNT_RANGE)).sort()).toEqual([
      'coins-debit',
      'coins-reversal',
    ]);
  });

  it('compares the absolute amount, with each side of the range open when unset', () => {
    expect(ids(applyDirectionAndAmount(items, 'all', { min: 100, max: null })).sort()).toEqual([
      'coins-credit',
      'coins-reversal',
    ]);
    expect(ids(applyDirectionAndAmount(items, 'all', { min: null, max: 50 }))).toEqual([
      'coins-debit',
    ]);
    expect(ids(applyDirectionAndAmount(items, 'debit', { min: 100, max: 200 }))).toEqual([
      'coins-reversal',
    ]);
  });

  it('leaves out a transaction with no coins once a filter is set', () => {
    expect(ids(applyDirectionAndAmount(items, 'all', OPEN_AMOUNT_RANGE))).toEqual(
      expect.arrayContaining(['items-lonely', 'lives-l1']),
    );
    for (const shown of [
      applyDirectionAndAmount(items, 'all', { min: 0, max: null }),
      applyDirectionAndAmount(items, 'debit', OPEN_AMOUNT_RANGE),
    ]) {
      expect(ids(shown)).not.toContain('items-lonely');
      expect(ids(shown)).not.toContain('lives-l1');
    }
  });

  it('leaves out item-only rows when filtering by direction or amount', () => {
    // When "items" filter is applied, transactions that moved items show only the item in amounts
    const itemOnly = applyFilter(
      joinStaffTransactions(
        toStaffMovements([
          coinsRow({
            movementType: 'DIRECT_PURCHASE_DEBIT',
            amount: -50,
            sourceReferenceId: 'o-1',
          }),
          itemRow('i1', 'o-1'),
        ]),
      ),
      'items',
      new Set(),
    );
    expect(itemOnly.length).toBe(1);
    expect(coinsAmountOf(itemOnly[0])).toBeNull();

    // With no direction or amount filters, the row is preserved
    expect(applyDirectionAndAmount(itemOnly, 'all', OPEN_AMOUNT_RANGE)).toEqual(itemOnly);

    // With direction or amount filters, it is excluded
    expect(applyDirectionAndAmount(itemOnly, 'debit', OPEN_AMOUNT_RANGE)).toEqual([]);
    expect(applyDirectionAndAmount(itemOnly, 'credit', OPEN_AMOUNT_RANGE)).toEqual([]);
    expect(applyDirectionAndAmount(itemOnly, 'all', { min: 10, max: null })).toEqual([]);
  });
});

describe('parseAmountBound', () => {
  it('reads an empty field as an open side', () => {
    expect(parseAmountBound('')).toBeNull();
    expect(parseAmountBound('   ')).toBeNull();
  });

  it('takes whole numbers and rejects decimals, text and negatives', () => {
    expect(parseAmountBound('0')).toBe(0);
    expect(parseAmountBound(' 120 ')).toBe(120);
    expect(parseAmountBound('12.5')).toBeUndefined();
    expect(parseAmountBound('12,5')).toBeUndefined();
    expect(parseAmountBound('-3')).toBeUndefined();
    expect(parseAmountBound('abc')).toBeUndefined();
    expect(parseAmountBound('1.000,5')).toBeUndefined();
    expect(parseAmountBound('1e3')).toBeUndefined();
  });
});

describe('amountRangeProblem', () => {
  it('has none for an open or ordered range', () => {
    expect(amountRangeProblem('', '')).toBeNull();
    expect(amountRangeProblem('10', '')).toBeNull();
    expect(amountRangeProblem('10', '10')).toBeNull();
  });

  it('says when a bound is not a number of 0 or more', () => {
    expect(amountRangeProblem('-1', '')).toBe('invalid');
    expect(amountRangeProblem('', 'abc')).toBe('invalid');
  });

  it('says when the minimum is over the maximum', () => {
    expect(amountRangeProblem('50', '10')).toBe('order');
  });
});

describe('amountRangeOf', () => {
  it('parses both bounds, and stays open while they have a problem', () => {
    expect(amountRangeOf('10', '')).toEqual({ min: 10, max: null });
    expect(amountRangeOf('50', '10')).toEqual(OPEN_AMOUNT_RANGE);
    expect(amountRangeOf('x', '10')).toEqual(OPEN_AMOUNT_RANGE);
  });
});
