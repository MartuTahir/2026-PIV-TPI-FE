import { coinsBalanceAfter, staffMovementParts } from './staff-economy';
import type { StaffMovement } from './staff-economy';

/** What the student panel of the staff economy screen counts, for the period loaded. */
export interface StaffStudentFigures {
  /** Coins balance after the newest coins movement read; null when there is none. */
  balance: number | null;
  /** Sum of the positive coins amounts. */
  credited: number;
  /** Sum of the negative coins amounts, as a positive number. */
  consumed: number;
  /** Transactions of the student (rows, not ledger entries). */
  movements: number;
}

/**
 * Figures of one student out of the transactions the screen already read. They cover the period
 * loaded, not the whole course. Only coins add up: an item or a life is not coins, and a reversal
 * counts on the side its amount is (a refund credits, undoing a reward consumes).
 * @param rows the student's transactions, newest first (the order the screen keeps)
 */
export function studentFigures(rows: readonly StaffMovement[]): StaffStudentFigures {
  let balance: number | null = null;
  let credited = 0;
  let consumed = 0;
  for (const row of rows) {
    balance ??= coinsBalanceAfter(row);
    for (const part of staffMovementParts(row)) {
      if (part.resource !== 'coins' || part.amount === null) continue;
      if (part.amount > 0) credited += part.amount;
      else consumed -= part.amount;
    }
  }
  return { balance, credited, consumed, movements: rows.length };
}
