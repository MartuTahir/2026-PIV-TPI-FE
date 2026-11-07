import { staffMovementParts } from './staff-economy';
import type { StaffMovement } from './staff-economy';

/** What the student panel of the staff economy screen adds up from the movements it read. */
export interface StaffStudentFigures {
  /** Coins balance after the newest transaction that moved coins; null when it does not say. */
  balance: number | null;
  /** Sum of the positive coins amounts, the "Acreditados" of the totals. */
  earned: number;
  /** Sum of the negative coins amounts, as a positive number: the "Utilizados" of the totals. */
  spent: number;
}

/**
 * Figures of one student out of the transactions the panel read: the whole course, or its most
 * recent part when the read was cut. Only coins add up: an item or a life is not coins, and a
 * reversal counts on the side its amount is (a refund credits, undoing a reward uses coins).
 *
 * The balance follows the rule of `coinsBalanceAfter` (the coins part of a transaction) but tells
 * apart "the newest coins transaction does not say its balance" (null, never an older one) from
 * "this transaction moved no coins" (look at the next one), which that function reads as the same.
 * @param rows the student's transactions, newest first (the order the screen keeps)
 */
export function studentFigures(rows: readonly StaffMovement[]): StaffStudentFigures {
  let balance: number | null = null;
  let balanceRead = false;
  let earned = 0;
  let spent = 0;
  for (const row of rows) {
    const coins = staffMovementParts(row).filter(part => part.resource === 'coins');
    // The newest transaction with coins tells the balance; an older one would tell a past one.
    if (!balanceRead && coins.length) {
      balance = coins[0].after;
      balanceRead = true;
    }
    for (const part of coins) {
      if (part.amount === null) continue;
      if (part.amount > 0) earned += part.amount;
      else spent -= part.amount;
    }
  }
  return { balance, earned, spent };
}
