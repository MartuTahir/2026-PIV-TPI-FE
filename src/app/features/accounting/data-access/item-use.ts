import type { AccountingItem, ItemScope } from './accounting.models';
import { layoutSelection } from './equip-layout';
import type { BagLayout } from './equip-layout';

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
  scope: ItemScope;
  /** Purchase time in ms; `Infinity` when this screen was not told it. */
  bought: number;
  /**
   * Uses left. Accounting reads them as an `int`, so there they are never missing; one this screen
   * was not told sorts as 0, ahead of a unit with uses on the same date.
   */
  usesLeft: number;
}

/** Whether a unit of `scope` takes part in a challenge, as Accounting `isApplicable` decides. */
function appliesTo(scope: ItemScope, { content, exam }: ChallengeContext): boolean {
  switch (scope) {
    case 'ALL':
      return true;
    case 'PRACTICAL_ONLY':
      return content === 'PRACTICAL';
    case 'THEORETICAL_ONLY':
      return content === 'THEORETICAL';
    case 'NO_EXAMS':
      return !exam;
    default:
      return false;
  }
}

/**
 * The order a challenge picks equipped units in: bought first, then fewer uses left, then id
 * (Accounting `ChallengeItemSelector.SELECTION_ORDER`). Accounting compares ids as UUIDs; two units
 * bought in the same millisecond with the same uses left are the only case this may read apart.
 */
function pickedFirst(a: EquippedUnit, b: EquippedUnit): number {
  return a.bought - b.bought || a.usesLeft - b.usesLeft || a.id.localeCompare(b.id);
}

function boughtAt(item: AccountingItem, id: string): number {
  const time = Date.parse(item.instanceCreated?.[id] ?? '');
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

/**
 * Units of the backpack that no challenge would use: a challenge reserves one unit of each effect,
 * the one it picks first, so another unit of the same effect waits as a spare in every challenge
 * where both apply. A unit counts as spare only when it waits in all of them; units with no effect
 * or a scope this screen does not know never compete, so they are never spare. A null scope is not
 * an unknown one: the mapper reads it as `ALL`, as Accounting does, so its unit competes. When a
 * unit of an effect has no purchase date here, which of them goes first is unknown, so none of them
 * is spare.
 * @param layout the backpack as the student arranged it, saved or not
 * @param itemOf the item of each unit
 * @returns the ids of the spare units
 */
export function spareUnits(
  layout: BagLayout,
  itemOf: ReadonlyMap<string, AccountingItem>,
): ReadonlySet<string> {
  const units: EquippedUnit[] = [];
  for (const id of layoutSelection(layout)) {
    const item = itemOf.get(id);
    if (!item?.effect || item.scope === 'OTHER') continue;
    units.push({
      id,
      effect: item.effect,
      scope: item.scope,
      bought: boughtAt(item, id),
      usesLeft: item.remainingUses ?? 0,
    });
  }
  const used = new Set<string>();
  for (const context of CONTEXTS) {
    const competing = units.filter(u => appliesTo(u.scope, context));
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
