import type {
  BackendCoinsMovement,
  BackendLivesMovement,
} from './accounting-http/backend-accounting.dto';

/** Resource a wallet movement affects. */
export type MovementResource = 'coins' | 'lives';

/** Resource filter of the movements list; `all` shows both. */
export type MovementResourceFilter = 'all' | MovementResource;

/** One row of the wallet movements list, normalized from either ledger. */
export interface WalletMovement {
  id: string;
  resource: MovementResource;
  /** Signed change: positive credits, negative debits. */
  amount: number;
  title: string;
  /** Kind of movement, shown under the title. */
  kindLabel: string;
  /** True for a reversal entry: it undoes an earlier movement instead of being a new one. */
  reversal: boolean;
  occurredAt: Date;
}

/** Movements of one calendar day, newest first. */
export interface MovementDayGroup {
  key: string;
  label: string;
  movements: WalletMovement[];
}

/** Totals of a period: gained/spent coins and net lives. */
export interface MovementSummary {
  coinsGained: number;
  coinsSpent: number;
  livesNet: number;
}

/** Periods offered by the list, in months back from today. */
export const MOVEMENT_PERIODS = [
  { value: '1', label: 'Último mes', months: 1 },
  { value: '3', label: 'Últimos 3 meses', months: 3 },
  { value: '12', label: 'Último año', months: 12 },
] as const;

const COIN_KIND_LABEL: Record<BackendCoinsMovement['movementType'], string> = {
  CHALLENGE_CREDIT: 'Desafío',
  DIRECT_PURCHASE_DEBIT: 'Mercado · Compra',
  AUCTION_WIN_DEBIT: 'Mercado · Subasta',
  COINS_REVERSAL: 'Reversión',
};

const LIFE_KIND_LABEL: Record<BackendLivesMovement['movementType'], string> = {
  INITIAL_CREDIT: 'Vidas iniciales',
  CHALLENGE_DEDUCT: 'Desafío',
  CHALLENGE_RECOVERY_CREDIT: 'Recuperación',
  LIFE_PURCHASE_CREDIT: 'Mercado · Compra',
  LIFE_REVERSAL: 'Reversión',
};

/**
 * Start of the period `months` back from `now`, as ISO-8601 for the `from` query param. When the
 * day does not exist in the target month (31 Mar minus 1 month) it clamps to that month's last day
 * instead of overflowing into the next one.
 */
export function periodStart(months: number, now: Date = new Date()): string {
  const start = new Date(now);
  const day = start.getDate();
  start.setDate(1);
  start.setMonth(start.getMonth() - months);
  const lastDay = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  start.setDate(Math.min(day, lastDay));
  return start.toISOString();
}

/** Merges both ledgers into one list, newest first. */
export function toWalletMovements(
  coins: readonly BackendCoinsMovement[],
  lives: readonly BackendLivesMovement[],
): WalletMovement[] {
  const rows: WalletMovement[] = [
    ...coins.map(entry => ({
      id: `coins-${entry.id}`,
      resource: 'coins' as const,
      amount: entry.amount,
      title: descriptionOr(entry.description, COIN_KIND_LABEL[entry.movementType]),
      kindLabel: COIN_KIND_LABEL[entry.movementType],
      reversal: entry.movementType === 'COINS_REVERSAL',
      occurredAt: new Date(entry.createdDatetime),
    })),
    ...lives.map(entry => ({
      id: `lives-${entry.id}`,
      resource: 'lives' as const,
      amount: entry.quantity,
      title: descriptionOr(entry.description, LIFE_KIND_LABEL[entry.movementType]),
      kindLabel: LIFE_KIND_LABEL[entry.movementType],
      reversal: entry.movementType === 'LIFE_REVERSAL',
      occurredAt: new Date(entry.createdDatetime),
    })),
  ];
  return rows.sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
}

/** Applies the resource filter and a case/accent-insensitive title search. */
export function filterMovements(
  movements: readonly WalletMovement[],
  resource: MovementResourceFilter,
  query: string,
): WalletMovement[] {
  const needle = normalize(query);
  return movements.filter(
    movement =>
      (resource === 'all' || movement.resource === resource) &&
      (needle === '' || normalize(`${movement.title} ${movement.kindLabel}`).includes(needle)),
  );
}

/**
 * Totals of the given movements. A coins reversal is not a new gain or spend: a refund (positive)
 * is netted against what was spent and a reversed credit (negative) against what was gained. The
 * reversed movement can fall outside the period, so neither side crosses zero.
 */
export function summarizeMovements(movements: readonly WalletMovement[]): MovementSummary {
  let gained = 0;
  let spent = 0;
  let refunded = 0;
  let clawedBack = 0;
  let livesNet = 0;
  for (const movement of movements) {
    if (movement.resource === 'lives') {
      livesNet += movement.amount;
    } else if (movement.reversal) {
      if (movement.amount >= 0) {
        refunded += movement.amount;
      } else {
        clawedBack += movement.amount;
      }
    } else if (movement.amount >= 0) {
      gained += movement.amount;
    } else {
      spent += movement.amount;
    }
  }
  return {
    coinsGained: Math.max(gained + clawedBack, 0),
    coinsSpent: Math.min(spent + refunded, 0),
    livesNet,
  };
}

/**
 * Groups already-sorted movements by calendar day. "Hoy" and "Ayer" are named;
 * older days use the long date.
 */
export function groupMovementsByDay(
  movements: readonly WalletMovement[],
  now: Date = new Date(),
): MovementDayGroup[] {
  const longDate = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: MovementDayGroup[] = [];
  for (const movement of movements) {
    const key = dayKey(movement.occurredAt);
    let group = groups.at(-1);
    if (group?.key !== key) {
      let label = longDate.format(movement.occurredAt);
      if (key === today) {
        label = 'Hoy';
      } else if (key === yesterday) {
        label = 'Ayer';
      }
      group = { key, label, movements: [] };
      groups.push(group);
    }
    group.movements.push(movement);
  }
  return groups;
}

function descriptionOr(description: string | null, fallback: string): string {
  const text = description?.trim();
  return text === undefined || text === '' ? fallback : text;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
