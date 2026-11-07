import type { AccountingItem } from './accounting.models';
import { layoutSelection } from './equip-layout';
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
  /** Whether the unit also goes into exams (`usable_in_exams`). */
  usableInExams: boolean;
  /** Purchase time in ms; `Infinity` when this screen was not told it. */
  bought: number;
  /**
   * Uses left. Accounting reads them as an `int`, so there they are never missing; one this screen
   * was not told sorts as 0, ahead of a unit with uses on the same date.
   */
  usesLeft: number;
}

/**
 * Whether a unit in `row` takes part in a challenge, as Accounting `ChallengeItemSelector` decides
 * with the rows proposed in tpi-accounting#470: Prácticos and Teóricos enter the challenges of
 * their kind, and Todos los desafíos both kinds. An exam takes a unit only when it goes into exams
 * (the "E" of its icon), whatever row it is in.
 */
function appliesTo(
  { row, usableInExams }: Pick<EquippedUnit, 'row' | 'usableInExams'>,
  { content, exam }: ChallengeContext,
): boolean {
  if (exam && !usableInExams) return false;
  switch (row) {
    case 'PRACTICAL':
      return content === 'PRACTICAL';
    case 'THEORETICAL':
      return content === 'THEORETICAL';
    case 'ALL_CHALLENGES':
      return true;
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
  /** Whether the unit also goes into exams (`usable_in_exams`); missing means it does. */
  usableInExams?: boolean;
  createdDatetime?: string;
  remainingUses?: number;
}

/**
 * Equipped units a challenge would reserve when the student enters it, as Accounting
 * `ChallengeItemSelector` picks them: the ones whose backpack row applies (see `appliesTo`),
 * oldest first, one per effect (units with no effect are all taken). This screen does not know the
 * teacher's item policy of the challenge (allowed effects, cap), so the challenge may still take
 * fewer of them.
 * @param units every instance of the student in the course
 * @param content what the challenge is about
 * @param exam whether the attempt is an exam; unknown here, so by default it is not
 */
export function unitsForChallenge<T extends OwnedUnit>(
  units: readonly T[],
  content: ChallengeContext['content'],
  exam = false,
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
  return units
    .filter(
      unit =>
        unit.status === 'EQUIPPED' &&
        unit.equippedRow != null &&
        appliesTo(
          { row: unit.equippedRow, usableInExams: unit.usableInExams !== false },
          { content, exam },
        ),
    )
    .map(unit => ({ unit, order: key(unit) }))
    .sort((a, b) => pickedFirst(a.order, b.order))
    .map(({ unit }) => unit)
    .filter(unit => {
      if (!unit.itemEffect) return true;
      if (seen.has(unit.itemEffect)) return false;
      seen.add(unit.itemEffect);
      return true;
    });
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
      usableInExams: item.usableInExams !== false,
      bought: boughtAt(item, id),
      usesLeft: item.remainingUses ?? 0,
    });
  }
  const used = new Set<string>();
  for (const context of CONTEXTS) {
    const competing = units.filter(u => appliesTo(u, context));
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
