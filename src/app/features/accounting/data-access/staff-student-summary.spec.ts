import { describe, expect, it } from 'vitest';

import type { StaffMovement } from './staff-economy';
import { studentFigures } from './staff-student-summary';

/** A movement of the student with only what the figures read; the rest stays empty. */
const movement = (
  resource: StaffMovement['resource'],
  amount: number | null,
  after: number | null,
  extra: Partial<StaffMovement> = {},
): StaffMovement => ({
  id: `${resource}-${amount}-${after}`,
  resource,
  studentId: 's1',
  movementType: 'X',
  chip: { label: 'purchase', tone: 'primary' },
  titleKey: 'x',
  itemName: null,
  amount,
  item: null,
  after,
  occurredAt: new Date('2026-10-08T21:47:00Z'),
  attemptId: null,
  orderRef: null,
  outcome: null,
  charges: null,
  reversedBy: null,
  reverts: null,
  reason: null,
  requestedByRole: null,
  ...extra,
});

describe('studentFigures', () => {
  it('counts nothing and has no balance without movements', () => {
    expect(studentFigures([])).toEqual({ balance: null, credited: 0, consumed: 0 });
  });

  it('adds credits and debits apart and takes the balance of the newest', () => {
    const rows = [movement('coins', -30, 170), movement('coins', 200, 200)];

    expect(studentFigures(rows)).toEqual({
      balance: 170,
      credited: 200,
      consumed: 30,
    });
  });

  it('counts the coins of a purchase, not the item it gave', () => {
    const purchase = movement('coins', -50, 150, { legs: [movement('items', 1, null)] });

    expect(studentFigures([purchase])).toEqual({
      balance: 150,
      credited: 0,
      consumed: 50,
    });
  });

  it('finds the coins balance when an item heads the transaction', () => {
    const purchase = movement('items', 1, null, { legs: [movement('coins', -50, 150)] });

    expect(studentFigures([purchase]).balance).toBe(150);
  });

  it('counts a reversal on the side its amount is', () => {
    const refund = movement('coins', 50, 200, { reverts: 'p1' });
    const purchase = movement('coins', -50, 150, { id: 'p1', reversedBy: 'r1' });

    expect(studentFigures([refund, purchase])).toEqual({
      balance: 200,
      credited: 50,
      consumed: 50,
    });
  });

  it('skips the balance of rows with no coins and takes the newest that has them', () => {
    const rows = [movement('lives', 1, 3), movement('coins', 10, 90)];

    expect(studentFigures(rows)).toEqual({ balance: 90, credited: 10, consumed: 0 });
  });

  it('does not take an older balance when the newest coins movement does not say it', () => {
    const rows = [movement('coins', 10, null), movement('coins', 20, 80)];

    expect(studentFigures(rows).balance).toBeNull();
  });

  it('has no coins balance nor sums with lives alone', () => {
    expect(studentFigures([movement('lives', -1, 2)])).toEqual({
      balance: null,
      credited: 0,
      consumed: 0,
    });
  });

  it('leaves out an amount of a type the front does not know', () => {
    expect(studentFigures([movement('coins', null, 40)])).toEqual({
      balance: 40,
      credited: 0,
      consumed: 0,
    });
  });
});
