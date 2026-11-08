import type { AccountingItem, ItemScope } from './accounting.models';
import { layoutSelection, rowsOf } from './equip-layout';
import type { BagLayout, BagRow } from './equip-layout';

/** A challenge as the reservation tells them apart: what it is about and whether it is an exam. */
interface ChallengeContext {
  content: 'PRACTICAL' | 'THEORETICAL';
  exam: boolean;
}

/** Every kind of challenge a student can open. */
const CONTEXTS: readonly ChallengeContext[] = [
  { content: 'PRACTICAL', exam: false },
  { content: 'PRACTICAL', exam: true },
  { content: 'THEORETICAL', exam: false },
  { content: 'THEORETICAL', exam: true },
];

/** An equipped unit with what the reservation reads of it. */
interface EquippedUnit {
  id: string;
  effect: string;
  /** Row the unit sits in: it decides which challenges take it. */
  row: BagRow;
  /** Purchase time in ms; `Infinity` when this screen was not told it. */
  bought: number;
  /**
   * Uses left. Accounting reads them as an `int`, so there they are never missing; one this screen
   * was not told sorts as 0, ahead of a unit with uses on the same date.
   */
  usesLeft: number;
}

/**
 * Whether a unit in `row` takes part in a challenge, as Accounting `ChallengeItemSelector`
 * decides since tpi-accounting#395: the row, not the scope of the item, says where it goes.
 */
function appliesTo(row: BagRow, { content, exam }: ChallengeContext): boolean {
  switch (row) {
    case 'PRACTICAL':
      return content === 'PRACTICAL';
    case 'THEORETICAL':
      return content === 'THEORETICAL';
    case 'EXERCISES_ONLY':
      return !exam;
    default:
      // The row comes from the wire: one this screen does not know takes part in nothing.
      return false;
  }
}

/** What the selection order reads of a unit. */
type SelectionKey = Pick<EquippedUnit, 'id' | 'bought' | 'usesLeft'>;

/**
 * The order a challenge picks equipped units in: bought first, then fewer uses left, then id
 * (Accounting `ChallengeItemSelector.SELECTION_ORDER`). Accounting compares ids as UUIDs; two units
 * bought in the same millisecond with the same uses left are the only case this may read apart.
 */
function pickedFirst(a: SelectionKey, b: SelectionKey): number {
  return a.bought - b.bought || a.usesLeft - b.usesLeft || a.id.localeCompare(b.id);
}

/** An owned instance as `GET /me/items` reports it, with what the reservation reads of it. */
export interface OwnedUnit {
  itemInstanceId: string;
  status: string;
  itemEffect?: string | null;
  /** Row of the backpack the unit is equipped in (`equipped_row`); null when it is not. */
  equippedRow?: BagRow | null;
  createdDatetime?: string;
  remainingUses?: number;
  /** Scope of the item (`applicable_challenge_scope`): the rows the student can equip it in. */
  applicableChallengeScope?: ItemScope | null;
}

/**
 * The item rules of a challenge that the front can know before entering it. With the Motor's
 * item policy (`GET .../item-policy`) they are the exact rules the reservation applies; without
 * it, only whether the challenge takes items (its intro) and the effects its node allows.
 */
export interface ChallengeItemRules {
  /** False when the challenge takes no items; null or absent when unknown. */
  itemsAllowed?: boolean | null;
  /** Effects allowed; absent means no restriction, an empty list means none. */
  allowedEffects?: readonly string[] | null;
  /** Most effects the challenge takes, as Accounting's cap counts them; absent means no limit. */
  maxItems?: number | null;
}

/** The Motor reads these names as the same effect (`AllowedItemEffect.canonicalAlias`). */
const CANONICAL_EFFECT: Readonly<Record<string, string>> = {
  ABSORB_FAILURE: 'SHIELD',
  SHIELD: 'SHIELD',
  XP_MULTIPLIER: 'BOOST_XP',
  BOOST_XP: 'BOOST_XP',
  COIN_MULTIPLIER: 'BOOST_COINS',
  BOOST_COINS: 'BOOST_COINS',
};

const canonicalEffect = (effect: string): string =>
  CANONICAL_EFFECT[effect.trim()] ?? effect.trim();

/**
 * Whether the rules let a unit with this effect into the challenge, as Accounting's
 * `ItemSelectionFilter.allowsEffect` decides: with a list of effects, a unit without an effect
 * does not go in either.
 */
export function challengeAllowsEffect(
  rules: ChallengeItemRules,
  effect: string | null | undefined,
): boolean {
  if (rules.itemsAllowed === false) return false;
  const allowed = rules.allowedEffects;
  if (allowed == null) return true;
  if (!effect) return false;
  const wanted = canonicalEffect(effect);
  return allowed.some(candidate => canonicalEffect(candidate) === wanted);
}

/** Equipped units whose backpack row applies to the challenge. */
function equippedFor<T extends OwnedUnit>(
  units: readonly T[],
  content: ChallengeContext['content'],
  exam: boolean,
): T[] {
  return units.filter(
    unit =>
      unit.status === 'EQUIPPED' &&
      unit.equippedRow != null &&
      appliesTo(unit.equippedRow, { content, exam }),
  );
}

/**
 * Equipped units a challenge would reserve when the student enters it, as Accounting
 * `ChallengeItemSelector` picks them: the ones whose backpack row applies and whose effect the
 * rules allow, oldest first, one per effect (units with no effect are all taken), then the cap.
 * @param units every instance of the student in the course
 * @param content what the challenge is about
 * @param exam whether the attempt is an exam; unknown here, so by default it is not
 * @param rules what the front knows of the challenge's item rules
 */
export function unitsForChallenge<T extends OwnedUnit>(
  units: readonly T[],
  content: ChallengeContext['content'],
  exam = false,
  rules: ChallengeItemRules = {},
): T[] {
  const picked = pickedBeforeCap(units, content, exam, rules);
  return hasCap(rules) ? picked.slice(0, rules.maxItems ?? 0) : picked;
}

/** A cap Accounting applies (`filter.maxItems() != null`); a negative one is treated as none. */
function hasCap(rules: ChallengeItemRules): boolean {
  return typeof rules.maxItems === 'number' && rules.maxItems >= 0;
}

/** The units the selection keeps before the cap cuts it, in Accounting's order. */
function pickedBeforeCap<T extends OwnedUnit>(
  units: readonly T[],
  content: ChallengeContext['content'],
  exam: boolean,
  rules: ChallengeItemRules,
): T[] {
  // The same order the backpack uses to tell the spare units apart (pickedFirst).
  const key = (unit: T): SelectionKey => {
    const parsed = Date.parse(unit.createdDatetime ?? '');
    return {
      id: unit.itemInstanceId,
      bought: Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed,
      usesLeft: unit.remainingUses ?? 0,
    };
  };
  const seen = new Set<string>();
  return equippedFor(units, content, exam)
    .filter(unit => challengeAllowsEffect(rules, unit.itemEffect))
    .map(unit => ({ unit, order: key(unit) }))
    .sort((a, b) => pickedFirst(a.order, b.order))
    .map(({ unit }) => unit)
    .filter(unit => {
      if (!unit.itemEffect) return true;
      // By the exact code, as Accounting's ChallengeItemSelector does (`seenEffects`).
      if (seen.has(unit.itemEffect)) return false;
      seen.add(unit.itemEffect);
      return true;
    });
}

/**
 * Equipped units that would go into the challenge by their backpack row, but that its rules
 * leave out: the challenge takes no items, does not allow their effect, or its cap leaves no room
 * for them. They stay equipped and are not spent.
 * @param units every instance of the student in the course
 * @param content what the challenge is about
 * @param exam whether the attempt is an exam
 * @param rules what the front knows of the challenge's item rules
 */
export function unitsBlockedByChallenge<T extends OwnedUnit>(
  units: readonly T[],
  content: ChallengeContext['content'],
  exam: boolean,
  rules: ChallengeItemRules,
): T[] {
  const byEffect = equippedFor(units, content, exam).filter(
    unit => !challengeAllowsEffect(rules, unit.itemEffect),
  );
  if (!hasCap(rules)) return byEffect;
  const overCap = pickedBeforeCap(units, content, exam, rules).slice(rules.maxItems ?? 0);
  return [...byEffect, ...overCap];
}

/**
 * Equipped units that would serve the challenge but sit in a row it does not use: a general item
 * equipped in Prácticos does not go into a theoretical challenge, though the student could move it
 * to Teóricos. Only the units the move would let in: the challenge takes their effect, no unit of
 * that effect goes in already, and as many as its cap leaves room for. They stay equipped and are
 * not spent.
 * @param units every instance of the student in the course
 * @param content what the challenge is about
 * @param exam whether the attempt is an exam
 * @param rules what the front knows of the challenge's item rules
 */
export function unitsInOtherRow<T extends OwnedUnit>(
  units: readonly T[],
  content: ChallengeContext['content'],
  exam: boolean,
  rules: ChallengeItemRules = {},
): T[] {
  const picked = unitsForChallenge(units, content, exam, rules);
  const room = hasCap(rules) ? Math.max((rules.maxItems ?? 0) - picked.length, 0) : Infinity;
  const effectsIn = new Set(picked.map(unit => unit.itemEffect).filter(Boolean));
  const context = { content, exam };
  const seen = new Set<string>();
  const movable = units.filter(unit => {
    if (unit.status !== 'EQUIPPED' || unit.equippedRow == null) return false;
    if (appliesTo(unit.equippedRow, context)) return false;
    const scope = unit.applicableChallengeScope;
    if (!scope || !rowsOf(scope).some(row => appliesTo(row, context))) return false;
    if (!challengeAllowsEffect(rules, unit.itemEffect)) return false;
    if (!unit.itemEffect) return true;
    // One unit of each effect goes in: a second one would wait as a spare after the move too.
    if (effectsIn.has(unit.itemEffect) || seen.has(unit.itemEffect)) return false;
    seen.add(unit.itemEffect);
    return true;
  });
  // Only as many as the cap leaves room for, after the units that already go in.
  return movable.slice(0, room);
}

function boughtAt(item: AccountingItem, id: string): number {
  const time = Date.parse(item.instanceCreated?.[id] ?? '');
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

/**
 * Units of the backpack that no challenge would use: a challenge reserves one unit of each effect,
 * the one it picks first, so another unit of the same effect waits as a spare in every challenge
 * where both units' rows apply (one effect for all the rows that enter a challenge). A unit counts
 * as spare only when it waits in all of them; units with no effect never compete, so they are never
 * spare. When a unit of an effect has no purchase date here, which of them goes first is unknown,
 * so none of them is spare.
 * @param layout the backpack as the student arranged it, saved or not
 * @param itemOf the item of each unit
 * @returns the ids of the spare units
 */
export function spareUnits(
  layout: BagLayout,
  itemOf: ReadonlyMap<string, AccountingItem>,
): ReadonlySet<string> {
  const units: EquippedUnit[] = [];
  for (const { itemInstanceId: id, row } of layoutSelection(layout)) {
    const item = itemOf.get(id);
    if (!item?.effect) continue;
    units.push({
      id,
      effect: item.effect,
      row,
      bought: boughtAt(item, id),
      usesLeft: item.remainingUses ?? 0,
    });
  }
  const used = new Set<string>();
  for (const context of CONTEXTS) {
    const competing = units.filter(u => appliesTo(u.row, context));
    const undated = new Set(competing.filter(u => u.bought === Infinity).map(u => u.effect));
    const taken = new Set<string>();
    for (const unit of competing.sort(pickedFirst)) {
      if (undated.has(unit.effect)) {
        used.add(unit.id);
        continue;
      }
      if (taken.has(unit.effect)) continue;
      taken.add(unit.effect);
      used.add(unit.id);
    }
  }
  return new Set(units.filter(unit => !used.has(unit.id)).map(unit => unit.id));
}
