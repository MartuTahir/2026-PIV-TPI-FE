import type { Tone } from '@2026-p4-fe/ui';

import {
  GRADE_CORRECTION_TYPES,
  type BackendCoinsMovement,
  type BackendItemMovement,
  type BackendLivesMovement,
} from './accounting-http/backend-accounting.dto';
import {
  COIN_KIND_KEYS,
  LIFE_KIND_KEYS,
  UNKNOWN_KIND_KEYS,
  localDay,
  normalize,
} from './accounting-movements';
import { itemArt, type ItemArt } from './item-art';
import {
  ITEM_MOVEMENT_MEANINGS,
  UNKNOWN_ITEM_MOVEMENT_KEY,
  type ItemLedgerUnit,
} from './item-ledger';

const INTERNAL_ID =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[0-9a-f]{32}\b/gi;

/**
 * A text of another service, safe to show: the screen never shows an id, and these texts are free
 * (a reversal keeps what its author wrote, as it was typed). Each id becomes an ellipsis, and a text
 * with nothing else reads as missing, so the screen uses its fallback.
 */
export function withoutIds(text: string | null | undefined): string | null {
  const clean = (text ?? '').replace(INTERNAL_ID, '…').trim();
  return clean.replace(/[…\s:;,.·-]/g, '') ? clean : null;
}

/** One row of `GET /accounting/courses/{courseId}/economy/movements`. */
export interface BackendStaffMovement {
  resource: 'COINS' | 'LIVES' | 'ITEMS';
  studentId: string;
  coins: BackendCoinsMovement | null;
  lives: BackendLivesMovement | null;
  item: BackendItemMovement | null;
  /** Who asked for a reversal; null on every other movement. */
  requestedByRole: string | null;
}

/** `GET /accounting/courses/{courseId}/economy/summary`. An average is null without accounts. */
export interface StaffEconomySummary {
  coins: {
    inCirculation: number;
    earned: number;
    spent: number;
    reserved: number;
    averagePerStudent: number | null;
  };
  lives: {
    lostTotal: number;
    averagePerStudent: number | null;
    studentsWithoutLives: number;
  };
  /** State of today, whatever the period. Missing until the backend of the handoff is deployed. */
  items?: {
    available: number;
    equipped: number;
    reserved: number;
    consumed: number;
    revoked: number;
  };
}

/** One confirmed Mercado sale, with the fields this screen reads. */
export interface BackendSale {
  orderRef?: string | null;
  itemName?: string | null;
  units: number;
}

/** A person of the roster: the `userId` is what Accounting and Motor call `studentId`. */
export interface StaffStudent {
  userId: string;
  /** Null when it has nothing to show: the screen says "Alumno". */
  name: string | null;
  studentNumber: string | null;
}

/** Query params of each option of the "Tipo" filter. */
export const MOVEMENT_FILTERS = {
  all: {},
  coins: { resource: ['COINS'] },
  purchase: { movement_type: ['DIRECT_PURCHASE_DEBIT'] },
  challenge: {
    movement_type: [
      'CHALLENGE_CREDIT',
      'CHALLENGE_ADJUSTMENT_CREDIT',
      'CHALLENGE_ADJUSTMENT_DEBIT',
    ],
  },
  auction: { movement_type: ['AUCTION_WIN_DEBIT'] },
  goal: { movement_type: ['COLLECTIVE_PURCHASE_DEBIT', 'COLLECTIVE_FORFEIT_DEBIT'] },
  lives: { resource: ['LIVES'] },
  items: { resource: ['ITEMS'] },
  reversal: { movement_type: ['COINS_REVERSAL', 'LIFE_REVERSAL'] },
} as const satisfies Record<string, Readonly<Record<string, readonly string[]>>>;

/** An option of the "Tipo" filter; labels are `accounting.staffEconomy.filter.*`. */
export type MovementFilter = keyof typeof MOVEMENT_FILTERS;

export const MOVEMENT_FILTER_NAMES = Object.keys(MOVEMENT_FILTERS) as MovementFilter[];

/** Chip of a movement: its label under `accounting.staffEconomy.chip.*` and its kit tone. */
export interface MovementChip {
  label: string;
  tone: Tone;
}

const CHIPS = {
  challenge: { label: 'challenge', tone: 'success' },
  adjustment: { label: 'adjustment', tone: 'gold' },
  purchase: { label: 'purchase', tone: 'primary' },
  auction: { label: 'auction', tone: 'secondary' },
  goal: { label: 'goal', tone: 'gold' },
  chest: { label: 'chest', tone: 'gold' },
  reversal: { label: 'reversal', tone: 'neutral' },
  life: { label: 'life', tone: 'danger' },
  item: { label: 'item', tone: 'secondary' },
  coins: { label: 'coins', tone: 'gold' },
} as const satisfies Record<string, MovementChip>;

const COIN_CHIPS: Readonly<Record<string, MovementChip>> = {
  CHALLENGE_CREDIT: CHIPS.challenge,
  CHALLENGE_ADJUSTMENT_CREDIT: CHIPS.adjustment,
  CHALLENGE_ADJUSTMENT_DEBIT: CHIPS.adjustment,
  DIRECT_PURCHASE_DEBIT: CHIPS.purchase,
  AUCTION_WIN_DEBIT: CHIPS.auction,
  COLLECTIVE_PURCHASE_DEBIT: CHIPS.goal,
  COLLECTIVE_FORFEIT_DEBIT: CHIPS.goal,
  CHEST_REWARD_CREDIT: CHIPS.chest,
  COINS_REVERSAL: CHIPS.reversal,
};

/** Movements of a challenge: their `sourceReferenceId` can be a Motor attempt. */
const CHALLENGE_TYPES: ReadonlySet<string> = new Set([
  'CHALLENGE_CREDIT',
  'COINS_REVERSAL',
  'CHALLENGE_DEDUCT',
  'CHALLENGE_RECOVERY_CREDIT',
  'LIFE_REVERSAL',
  ...GRADE_CORRECTION_TYPES,
]);

/** The result a challenge movement states by its own type. */
const OUTCOMES: Readonly<Record<string, 'approved' | 'disapproved'>> = {
  CHALLENGE_CREDIT: 'approved',
  CHALLENGE_RECOVERY_CREDIT: 'approved',
  CHALLENGE_DEDUCT: 'disapproved',
};

const REVERSALS: ReadonlySet<string> = new Set(['COINS_REVERSAL', 'LIFE_REVERSAL']);

const lookup = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(table, key) ? table[key] : undefined;

/** A movement ready for the view. No id of it is ever shown; `id` only tells the rows apart. */
export interface StaffMovement {
  id: string;
  resource: 'coins' | 'lives' | 'items';
  studentId: string;
  movementType: string;
  chip: MovementChip;
  /** i18n key of the title; an item title takes `{{ item }}`. */
  titleKey: string;
  itemName: string | null;
  /** Signed change, of coins, lives or item units and charges; null for an unknown item type. */
  amount: number | null;
  /** Sprite of the item and what its amount counts, in an item movement. */
  item: { art: ItemArt; unit: ItemLedgerUnit } | null;
  /** Coins or lives after the movement; null in an item movement. */
  after: number | null;
  occurredAt: Date;
  /** Motor attempt that caused it, to name the challenge. */
  attemptId: string | null;
  /** Mercado order of a direct purchase, to name the item. */
  orderRef: string | null;
  outcome: 'approved' | 'disapproved' | null;
  /** Charges left and total, in an item movement. */
  charges: { left: number; max: number } | null;
  /** Row id of the reversal that undid this one, if any. */
  reversedBy: string | null;
  /** Row id of the movement this reversal undoes, if any. */
  reverts: string | null;
  /** Free text of the reversal. Only a reversal: elsewhere `description` carries internal ids. */
  reason: string | null;
  requestedByRole: string | null;
}

/** A row without its movement entry: the backend broke its own contract, so it is dropped. */
export function toStaffMovements(rows: readonly BackendStaffMovement[]): StaffMovement[] {
  return rows.flatMap(row => {
    if (row.resource === 'ITEMS' && row.item) return [fromItem(row, row.item)];
    if (row.resource === 'COINS' && row.coins) return [fromCoins(row, row.coins)];
    if (row.resource === 'LIVES' && row.lives) return [fromLives(row, row.lives)];
    return [];
  });
}

function ledgerFields(
  row: BackendStaffMovement,
  resource: 'coins' | 'lives',
  entry: BackendCoinsMovement | BackendLivesMovement,
): Omit<StaffMovement, 'chip' | 'titleKey' | 'amount' | 'after' | 'orderRef' | 'item'> {
  const reversal = REVERSALS.has(entry.movementType);
  const rowId = (id: string | null): string | null => (id ? `${resource}-${id}` : null);
  const reason = withoutIds(entry.description);
  return {
    id: `${resource}-${entry.id}`,
    resource,
    studentId: row.studentId,
    movementType: entry.movementType,
    itemName: null,
    occurredAt: new Date(entry.createdDatetime),
    attemptId: CHALLENGE_TYPES.has(entry.movementType) ? entry.sourceReferenceId : null,
    outcome: lookup(OUTCOMES, entry.movementType) ?? null,
    charges: null,
    reversedBy: rowId(entry.reversedByEntryId),
    reverts: rowId(entry.reversionOfId),
    reason: reversal ? reason : null,
    requestedByRole: reversal ? row.requestedByRole : null,
  };
}

function fromCoins(row: BackendStaffMovement, entry: BackendCoinsMovement): StaffMovement {
  return {
    ...ledgerFields(row, 'coins', entry),
    chip: lookup(COIN_CHIPS, entry.movementType) ?? CHIPS.coins,
    titleKey: lookup(COIN_KIND_KEYS, entry.movementType) ?? UNKNOWN_KIND_KEYS.coins,
    amount: entry.amount,
    after: entry.balanceAfter,
    item: null,
    orderRef: entry.movementType === 'DIRECT_PURCHASE_DEBIT' ? entry.sourceReferenceId : null,
  };
}

function fromLives(row: BackendStaffMovement, entry: BackendLivesMovement): StaffMovement {
  let chip: MovementChip = CHIPS.life;
  if (GRADE_CORRECTION_TYPES.has(entry.movementType)) chip = CHIPS.adjustment;
  else if (REVERSALS.has(entry.movementType)) chip = CHIPS.reversal;
  return {
    ...ledgerFields(row, 'lives', entry),
    chip,
    titleKey: lookup(LIFE_KIND_KEYS, entry.movementType) ?? UNKNOWN_KIND_KEYS.lives,
    amount: entry.quantity,
    after: entry.livesAfter,
    item: null,
    orderRef: null,
  };
}

const ITEM_TITLES: ReadonlySet<string> = new Set([
  'ACQUIRED',
  'RESOLVED',
  'CHARGE_RESTORED',
  'RECTIFICATION_SPENT',
  'RECTIFICATION_RESTORED',
  'REVOKED',
]);

function fromItem(row: BackendStaffMovement, entry: BackendItemMovement): StaffMovement {
  const meaning = lookup(ITEM_MOVEMENT_MEANINGS, entry.movementType);
  const itemName = withoutIds(entry.itemName);
  return {
    id: `items-${entry.id}`,
    resource: 'items',
    studentId: row.studentId,
    movementType: entry.movementType,
    chip: entry.movementType.startsWith('RECTIFICATION_') ? CHIPS.adjustment : CHIPS.item,
    // The title names the item, so one without a name to show takes the name of its kind.
    titleKey:
      itemName && ITEM_TITLES.has(entry.movementType)
        ? `accounting.staffEconomy.itemTitle.${entry.movementType}`
        : (meaning?.kindKey ?? UNKNOWN_ITEM_MOVEMENT_KEY),
    itemName,
    amount: meaning?.amount ?? null,
    item: { art: itemArt(entry.itemType, entry.maxCharges), unit: meaning?.unit ?? 'unit' },
    after: null,
    occurredAt: new Date(entry.createdDatetime),
    attemptId: entry.challengeId,
    orderRef: null,
    outcome: null,
    charges: { left: entry.remainingUsesAfter, max: entry.maxCharges },
    reversedBy: null,
    reverts: null,
    reason: null,
    requestedByRole: null,
  };
}

/** Most students the endpoint takes in one query. */
export const MAX_STUDENT_IDS = 100;

/** Students whose name or file number contains `term`, ignoring case and accents. */
export function matchingStudents(roster: readonly StaffStudent[], term: string): StaffStudent[] {
  const needle = normalize(term);
  return roster.filter(
    student =>
      normalize(student.name ?? '').includes(needle) ||
      normalize(student.studentNumber ?? '').includes(needle),
  );
}

/** Ids to ask for, up to what the endpoint takes. `undefined` for an empty term: no filter. */
export function matchingStudentIds(
  roster: readonly StaffStudent[],
  term: string,
): string[] | undefined {
  if (!normalize(term)) return undefined;
  return matchingStudents(roster, term)
    .slice(0, MAX_STUDENT_IDS)
    .map(student => student.userId);
}

/** The screen always reads in the time of Argentina, UTC-3 all year, whoever looks at it. */
export const ARGENTINA_TIME_ZONE = 'America/Argentina/Buenos_Aires';
const ARGENTINA_OFFSET = '-03:00';
const ARGENTINA_OFFSET_MS = 3 * 60 * 60 * 1000;

/** The instant moved so that its UTC fields read as the clock of Argentina. */
const onArgentinaClock = (instant: Date): Date => new Date(instant.getTime() - ARGENTINA_OFFSET_MS);

/** `yyyy-mm-dd` of a calendar date held in the UTC fields. */
const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

/** `yyyy-mm-dd` of an instant in Argentina. */
export function argentinaDay(instant: Date): string {
  return isoDay(onArgentinaClock(instant));
}

/** Time window of the backend: `from` included, `to` excluded. An unset day leaves it open. */
export interface EconomyWindow {
  from?: string;
  to?: string;
}

/**
 * Window of two days of Argentina, both included, e.g. `2026-10-01T00:00:00-03:00`. `null` when
 * `from` is after `to`, which is never asked for. A day that is not complete yet reads as unset,
 * as a date input goes through partial years.
 */
export function economyWindow(fromDay: string, toDay: string): EconomyWindow | null {
  const start = localDay(fromDay);
  const end = localDay(toDay);
  if (start && end && start > end) return null;
  const midnight = (day: string): string => `${day}T00:00:00${ARGENTINA_OFFSET}`;
  const next = new Date(`${toDay}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return {
    ...(start ? { from: midnight(fromDay) } : {}),
    ...(end ? { to: midnight(isoDay(next)) } : {}),
  };
}

/** Period presets of the header. */
export const ECONOMY_PERIODS = ['month', 'week', 'course', 'custom'] as const;
export type EconomyPeriod = (typeof ECONOMY_PERIODS)[number];

/** The days a preset stands for, in Argentina: from the 1st, from Monday, or the course (open). */
export function periodDays(
  period: Exclude<EconomyPeriod, 'custom'>,
  now: Date = new Date(),
): { from: string; to: string } {
  if (period === 'course') return { from: '', to: '' };
  const today = onArgentinaClock(now);
  const start = new Date(today);
  start.setUTCDate(period === 'month' ? 1 : today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
  return { from: isoDay(start), to: isoDay(today) };
}

/** Purchases of one student in a page, with the days that cover them. */
export interface PurchaseLookup {
  studentId: string;
  from: string;
  to: string;
}

/**
 * One Mercado query per student with a direct purchase on the page. It widens a day each way: the
 * ledger and Mercado may disagree on the day of a purchase made near midnight, and the row is then
 * found by its order, so a wider window cannot match the wrong one.
 */
export function purchaseLookups(movements: readonly StaffMovement[]): PurchaseLookup[] {
  const spans = new Map<string, { min: number; max: number }>();
  for (const { studentId, orderRef, occurredAt } of movements) {
    if (!orderRef) continue;
    const time = occurredAt.getTime();
    const span = spans.get(studentId);
    spans.set(studentId, {
      min: Math.min(span?.min ?? time, time),
      max: Math.max(span?.max ?? time, time),
    });
  }
  const shifted = (time: number, days: number): string => {
    const date = new Date(time);
    date.setUTCDate(date.getUTCDate() + days);
    return argentinaDay(date);
  };
  return [...spans].map(([studentId, { min, max }]) => ({
    studentId,
    from: shifted(min, -1),
    to: shifted(max, 1),
  }));
}
