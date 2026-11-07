import { staffMovementParts } from './staff-economy';
import type { StaffMovement } from './staff-economy';

/** What the student panel of the staff economy screen adds up from the movements it read. */
export interface StaffStudentFigures {
  /** Coins balance after the newest transaction that moved coins; null when it does not say. */
  balance: number | null;
  /** Sum of the positive coins amounts. */
  credited: number;
  /** Sum of the negative coins amounts, as a positive number. */
  consumed: number;
}

/**
 * Figures of one student out of the transactions the panel read: the whole course, or its most
 * recent part when the read was cut. Only coins add up: an item or a life is not coins, and a
 * reversal counts on the side its amount is (a refund credits, undoing a reward consumes).
 * @param rows the student's transactions, newest first (the order the screen keeps)
 */
export function studentFigures(rows: readonly StaffMovement[]): StaffStudentFigures {
  let balance: number | null = null;
  let balanceRead = false;
  let credited = 0;
  let consumed = 0;
  for (const row of rows) {
    const coins = staffMovementParts(row).filter(part => part.resource === 'coins');
    // The newest transaction with coins tells the balance; an older one would tell a past one.
    if (!balanceRead && coins.length) {
      balance = coins[0].after;
      balanceRead = true;
    }
    for (const part of coins) {
      if (part.amount === null) continue;
      if (part.amount > 0) credited += part.amount;
      else consumed -= part.amount;
    }
  }
  return { balance, credited, consumed };
}
