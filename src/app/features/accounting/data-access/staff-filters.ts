import {
  applyFilter,
  staffMovementParts,
  type FilteredMovement,
  type MovementFilter,
  type StaffMovement,
} from './staff-economy';

/**
 * The transactions of any of several types, in the order of the list. None picked is every type.
 * "Ítems" shows only the item of a purchase when it is alone; beside another type that takes the
 * same transaction, the transaction shows whole.
 */
export function applyTypes(
  transactions: readonly StaffMovement[],
  types: readonly MovementFilter[],
  chestOrders: ReadonlySet<string>,
): FilteredMovement[] {
  if (types.length <= 1) return applyFilter(transactions, types[0] ?? 'all', chestOrders);
  const shown = new Map<string, FilteredMovement>();
  // A purchase whole before its item alone: the other types show every part.
  for (const type of [...types].sort((a, b) => Number(a === 'items') - Number(b === 'items'))) {
    for (const item of applyFilter(transactions, type, chestOrders)) {
      if (!shown.has(item.movement.id)) shown.set(item.movement.id, item);
    }
  }
  return transactions.flatMap(movement => shown.get(movement.id) ?? []);
}

/** Credits, debits, both or neither picked, as one direction: both or neither is every one. */
export function directionOf(picks: readonly string[]): MovementDirection {
  const credit = picks.includes('credit');
  const debit = picks.includes('debit');
  if (credit === debit) return 'all';
  return credit ? 'credit' : 'debit';
}

/** Which side of the coins ledger a transaction is on; labels are `…staffEconomy.filters.direction.*`. */
export type MovementDirection = 'all' | 'credit' | 'debit';
export const MOVEMENT_DIRECTIONS: readonly MovementDirection[] = ['all', 'credit', 'debit'];

/** Amount filter in absolute coins; an unset bound leaves that side open. */
export interface AmountRange {
  min: number | null;
  max: number | null;
}

/** No direction and no range: every transaction stays. */
export const OPEN_AMOUNT_RANGE: AmountRange = { min: null, max: null };

/**
 * Signed coins amount of a transaction: its coins part, heading it or not (a purchase is the coins
 * debit plus the item it gave). Null when it moved no coins, or when the amount is unknown.
 */
export function coinsAmountOf(item: FilteredMovement): number | null {
  return staffMovementParts(item.movement).find(part => part.resource === 'coins')?.amount ?? null;
}

/**
 * Sums the coins credited and used across filtered movements:
 * a credit (amount > 0) adds to earned; a debit (amount < 0) adds to spent.
 */
export function coinsTotalsOf(items: readonly FilteredMovement[]): {
  earned: number;
  spent: number;
} {
  let earned = 0;
  let spent = 0;
  for (const item of items) {
    const amount = coinsAmountOf(item);
    if (amount !== null) {
      if (amount > 0) earned += amount;
      else if (amount < 0) spent += Math.abs(amount);
    }
  }
  return { earned, spent };
}

/**
 * Keeps the transactions of one direction and inside the range: a credit adds coins (> 0), a debit
 * takes them (< 0), and the range compares the absolute amount. A reversal reads by its own sign.
 * A transaction with no coins part (only items or lives) is kept only when no direction and no
 * range is set: it has no amount to compare.
 */
export function applyDirectionAndAmount(
  items: readonly FilteredMovement[],
  direction: MovementDirection,
  range: AmountRange,
): FilteredMovement[] {
  if (direction === 'all' && range.min === null && range.max === null) return [...items];
  return items.filter(item => {
    const amount = coinsAmountOf(item);
    if (amount === null) return false;
    if (direction === 'credit' && amount <= 0) return false;
    if (direction === 'debit' && amount >= 0) return false;
    const size = Math.abs(amount);
    return (range.min === null || size >= range.min) && (range.max === null || size <= range.max);
  });
}

/** A number of coins as typed: digits of a whole amount. */
const AMOUNT_TEXT = /^\d+$/;

/**
 * Parses what the person typed: empty → null (that side is open); not a whole number of 0 or more →
 * undefined (invalid). Coins are whole integer amounts; decimals and thousands separators are rejected.
 */
export function parseAmountBound(text: string): number | null | undefined {
  const clean = text.trim();
  if (!clean) return null;
  if (!AMOUNT_TEXT.test(clean)) return undefined;
  const value = Number(clean);
  return Number.isSafeInteger(value) ? value : undefined;
}

/** Null when ok; 'invalid' when a bound is not a number of 0 or more; 'order' when min > max. */
export function amountRangeProblem(min: string, max: string): null | 'invalid' | 'order' {
  const low = parseAmountBound(min);
  const high = parseAmountBound(max);
  if (low === undefined || high === undefined) return 'invalid';
  return low !== null && high !== null && low > high ? 'order' : null;
}

/** The range of two typed bounds; open on both sides while they have a problem. */
export function amountRangeOf(min: string, max: string): AmountRange {
  if (amountRangeProblem(min, max)) return OPEN_AMOUNT_RANGE;
  return { min: parseAmountBound(min) ?? null, max: parseAmountBound(max) ?? null };
}
