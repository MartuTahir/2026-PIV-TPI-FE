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
  { value: '1', labelKey: 'accounting.movements.periods.1', months: 1 },
  { value: '3', labelKey: 'accounting.movements.periods.3', months: 3 },
  { value: '12', labelKey: 'accounting.movements.periods.12', months: 12 },
] as const;

/** Period value of the "from/to" range the student picks day by day. */
export const CUSTOM_PERIOD = 'custom';

/** Time window of a movements query, ISO-8601: `from` inclusive, `to` exclusive. */
export interface MovementWindow {
  from: string;
  to: string;
}

/** Why a custom range cannot be asked for yet: a day is missing, or "from" is after "to". */
export type CustomRangeProblem = 'incomplete' | 'invalid';

/**
 * Window of a custom range of local days (`yyyy-mm-dd`, as a date input gives them). Both days
 * are included, so `to` is the start of the day after `toDay`, matching the exclusive bound of
 * the backend.
 */
export function customWindow(fromDay: string, toDay: string): MovementWindow | CustomRangeProblem {
  const start = localDay(fromDay);
  const end = localDay(toDay);
  if (!start || !end) {
    return 'incomplete';
  }
  if (start > end) {
    return 'invalid';
  }
  end.setDate(end.getDate() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}

/** i18n key of the kind of each coins movement (`accounting.movements.kinds.coins.*`). */
const coinKindKey = (type: BackendCoinsMovement['movementType']): string =>
  `accounting.movements.kinds.coins.${type}`;

/** i18n key of the kind of each lives movement (`accounting.movements.kinds.lives.*`). */
const lifeKindKey = (type: BackendLivesMovement['movementType']): string =>
  `accounting.movements.kinds.lives.${type}`;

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

/** Translates an i18n key in the active language. */
export type Translate = (key: string) => string;

/**
 * Merges both ledgers into one list, newest first. `translate` names the kind of each
 * movement, which is also the title of a movement without a description.
 */
export function toWalletMovements(
  coins: readonly BackendCoinsMovement[],
  lives: readonly BackendLivesMovement[],
  translate: Translate,
): WalletMovement[] {
  const rows: WalletMovement[] = [
    ...coins.map(entry => ({
      id: `coins-${entry.id}`,
      resource: 'coins' as const,
      amount: entry.amount,
      title: descriptionOr(entry.description, translate(coinKindKey(entry.movementType))),
      kindLabel: translate(coinKindKey(entry.movementType)),
      reversal: entry.movementType === 'COINS_REVERSAL',
      occurredAt: new Date(entry.createdDatetime),
    })),
    ...lives.map(entry => ({
      id: `lives-${entry.id}`,
      resource: 'lives' as const,
      amount: entry.quantity,
      title: descriptionOr(entry.description, translate(lifeKindKey(entry.movementType))),
      kindLabel: translate(lifeKindKey(entry.movementType)),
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

/** How the day groups are named: today and yesterday by name, older days by `locale`. */
export interface DayLabels {
  locale: string;
  today: string;
  yesterday: string;
}

/**
 * Groups already-sorted movements by calendar day. Today and yesterday are named;
 * older days use the long date of `labels.locale`.
 */
export function groupMovementsByDay(
  movements: readonly WalletMovement[],
  labels: DayLabels,
  now: Date = new Date(),
): MovementDayGroup[] {
  const longDate = new Intl.DateTimeFormat(labels.locale, {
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
        label = labels.today;
      } else if (key === yesterday) {
        label = labels.yesterday;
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

/** Local midnight of a `yyyy-mm-dd` day, or undefined when the text is not a real day. */
function localDay(text: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    return undefined;
  }
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
