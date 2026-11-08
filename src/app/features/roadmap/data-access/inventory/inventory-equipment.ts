import type { AccountingItem, ItemScope } from '../../../accounting/data-access/accounting.models';
import { backendItemsToAccountingItems } from '../../../accounting/data-access/accounting-http/accounting-mapper';
import type {
  BackendChallengeScope,
  BackendEquipSelectionItem,
  BackendEquipSummaryItem,
  BackendItemStatus,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import {
  canEquipIn,
  fitsBackpack,
  isEquippable,
  selectionWithRows,
  unitIds,
  type ItemFit,
  type UnitToPlace,
} from '../../../accounting/data-access/equip-layout';
import type { InventoryItemView } from './inventory.models';

/**
 * Equipment rules of the Roadmap inventory. The rules are the ones of the backpack of Accounting
 * (rows by scope, at most nine units), read from its own code so both screens always agree.
 *
 * The student picks units into a selection and the whole selection is saved at once: Accounting
 * keeps EQUIPPED exactly the instances it is given, each in its row. This screen does not show
 * rows, so a unit keeps the row Accounting has for it and a new one takes the first free row.
 */

/** Type of challenge the student equips for, named after its scope; `ANY` shows every item. */
export type EquipmentFilter = 'ANY' | 'PRACTICAL_ONLY' | 'THEORETICAL_ONLY';

/** Instance ids picked to be equipped. Never mutated: a change builds a new set. */
export type EquipmentSelection = ReadonlySet<string>;

/** States a unit can be picked in: a reserved one is in an attempt and a consumed one is spent. */
const PICKABLE_STATUSES: readonly string[] = ['AVAILABLE', 'EQUIPPED'];

/** Reads a unit of the Roadmap inventory as Accounting's own item, so both group alike. */
function asAccountingUnit(item: InventoryItemView): BackendEquipSummaryItem {
  return {
    itemInstanceId: item.itemInstanceId,
    catalogItemId: item.catalogItemId,
    itemName: item.itemName,
    itemType: item.itemType,
    itemEffect: item.itemEffect,
    // The mapper leaves out a unit whose scope it does not know, so the cast loses nothing.
    applicableChallengeScope: item.applicableChallengeScope as BackendChallengeScope,
    // This screen only places units in rows, which do not depend on exams: a missing value
    // changes nothing here.
    usableInExams: item.usableInExams ?? true,
    // Narrowed by the status filter of `equippableStacks`.
    status: item.status as BackendItemStatus,
    maxCharges: item.maxCharges,
    remainingUses: item.remainingUses,
  };
}

/**
 * Items the student can equip, one per catalog item and charges left, each with its units.
 * Units in an attempt or already consumed are left out, and so are items whose scope has no row
 * in the backpack: no challenge would take them.
 */
export function equippableStacks(items: readonly InventoryItemView[]): AccountingItem[] {
  const pickable = items.filter(item => PICKABLE_STATUSES.includes(item.status));
  return backendItemsToAccountingItems(pickable.map(asAccountingUnit)).filter(stack =>
    isEquippable(stack),
  );
}

/**
 * Equipped items the backpack cannot list because their scope has no row (Accounting equips
 * them from elsewhere). They stay in the selection, so a save would keep them equipped; the
 * screen shows them in the team so the student can take them out. They are not counted against
 * the nine: no row of the backpack holds them.
 */
export function equippedStrays(items: readonly InventoryItemView[]): AccountingItem[] {
  const equipped = items.filter(item => item.status === 'EQUIPPED');
  return backendItemsToAccountingItems(equipped.map(asAccountingUnit)).filter(
    stack => !isEquippable(stack),
  );
}

/** Instances that are equipped now. */
export function equippedIds(items: readonly InventoryItemView[]): EquipmentSelection {
  return new Set(items.filter(item => item.status === 'EQUIPPED').map(item => item.itemInstanceId));
}

/** True when an item is used in a challenge of this type: a general item or one of that type. */
export function fitsFilter(stack: AccountingItem, filter: EquipmentFilter): boolean {
  return filter === 'ANY' || stack.scope === 'ALL' || stack.scope === filter;
}

/** Units of an item that are picked. */
export function pickedUnits(stack: AccountingItem, selection: EquipmentSelection): number {
  return unitIds(stack).filter(id => selection.has(id)).length;
}

/**
 * Scopes of the units in use in a challenge. Each one keeps its slot of the backpack and goes back
 * to it when the challenge ends, so it counts against the nine like a picked unit. This screen
 * does not keep the row of a unit, so it counts by scope; the save places it in its exact row
 * (`onTopOfEquipped`) and answers `fits: false` if that row has no room left.
 */
export function heldScopes(items: readonly InventoryItemView[]): ItemScope[] {
  const reserved = items.filter(item => item.status === 'RESERVED');
  return backendItemsToAccountingItems(reserved.map(asAccountingUnit))
    .filter(stack => isEquippable(stack))
    .flatMap(stack => unitIds(stack).map(() => stack.scope));
}

/**
 * What decides the rows of each picked unit, for the size of the backpack, with the units in use
 * in a challenge (`held`). It counts every picked unit, also those the screen does not show for
 * the chosen type of challenge. A picked id that is not an item of the list (a unit whose scope
 * has no row) is left out so it never blocks the others.
 */
function pickedFits(
  selection: EquipmentSelection,
  stacks: readonly AccountingItem[],
  held: readonly ItemScope[],
): ItemFit[] {
  const fitById = new Map<string, ItemFit>();
  for (const stack of stacks) {
    for (const id of unitIds(stack)) fitById.set(id, stack);
  }
  return [
    ...held.map(scope => ({ scope })),
    ...[...selection].flatMap(id => {
      const fit = fitById.get(id);
      return fit ? [fit] : [];
    }),
  ];
}

/**
 * True when one more unit of the item can be picked: it has one left and the backpack has room,
 * counting the units in use in a challenge (`held`, from `heldScopes`).
 */
export function canPickMore(
  stack: AccountingItem,
  selection: EquipmentSelection,
  stacks: readonly AccountingItem[],
  held: readonly ItemScope[] = [],
): boolean {
  return (
    pickedUnits(stack, selection) < unitIds(stack).length &&
    fitsBackpack([...pickedFits(selection, stacks, held), stack])
  );
}

/**
 * True when pressing the item takes its units out of the team instead of adding one: some are
 * picked and no other fits (all of them are picked, or the backpack has no room left).
 */
export function pressRemoves(
  stack: AccountingItem,
  selection: EquipmentSelection,
  stacks: readonly AccountingItem[],
  held: readonly ItemScope[] = [],
): boolean {
  return pickedUnits(stack, selection) > 0 && !canPickMore(stack, selection, stacks, held);
}

/**
 * True when there are units left to pick but none of them fits: the student has to take one out
 * first. Having picked everything they own is not a full backpack.
 */
export function isBackpackFull(
  selection: EquipmentSelection,
  stacks: readonly AccountingItem[],
  held: readonly ItemScope[] = [],
): boolean {
  const hasUnitsLeft = stacks.some(stack => pickedUnits(stack, selection) < unitIds(stack).length);
  return hasUnitsLeft && !stacks.some(stack => canPickMore(stack, selection, stacks, held));
}

/**
 * What pressing an item does: it picks one more unit while there is a unit left and room in the
 * backpack, and takes all its units out when there is not, so repeated presses cycle through
 * 0, 1, 2... and back. `blocked` is true when nothing was picked because the backpack is full.
 */
export function pressStack(
  stack: AccountingItem,
  selection: EquipmentSelection,
  stacks: readonly AccountingItem[],
  held: readonly ItemScope[] = [],
): { selection: EquipmentSelection; blocked: boolean } {
  const units = unitIds(stack);
  if (canPickMore(stack, selection, stacks, held)) {
    const next = units.find(id => !selection.has(id));
    return { selection: new Set([...selection, ...(next ? [next] : [])]), blocked: false };
  }
  const own = new Set(units);
  const picked = units.some(id => selection.has(id));
  return {
    selection: picked ? new Set([...selection].filter(id => !own.has(id))) : selection,
    blocked: !picked,
  };
}

/** Removes one unit of an item from the selection. */
export function dropUnit(stack: AccountingItem, selection: EquipmentSelection): EquipmentSelection {
  const last = [...unitIds(stack)].reverse().find(id => selection.has(id));
  return last ? new Set([...selection].filter(id => id !== last)) : selection;
}

/** True when the selection is not what is equipped now. */
export function differsFrom(selection: EquipmentSelection, equipped: EquipmentSelection): boolean {
  return selection.size !== equipped.size || [...selection].some(id => !equipped.has(id));
}

/** True when both selections hold the same instances, whatever their order. */
export function sameSelection(a: EquipmentSelection, b: EquipmentSelection): boolean {
  return !differsFrom(a, b);
}

/**
 * The selection to save, built on what Accounting has equipped right now and not on what this
 * screen read earlier: only what the student changed here is applied (the units added and the
 * units taken out). A save replaces everything that is equipped, so building it from an older
 * read would unequip, without a word, what was equipped from another tab in the meantime.
 *
 * Each unit is sent with its row: one already equipped keeps the row Accounting has for it, and
 * one added here takes the first free row it fits (`selectionWithRows`).
 *
 * `fits` is false when the team that results would not fit the backpack because of units added
 * on this screen (something else was equipped elsewhere meanwhile); `items` is then empty. A save
 * that only takes units out always fits.
 *
 * A unit the student added that Accounting no longer lists as pickable (a challenge reserved it,
 * it was consumed) is not sent: the save would come back with it rejected and a team that
 * is otherwise fine would show an error. They are counted in `gone` so the page can say so.
 *
 * A unit in use in a challenge (RESERVED with a row) is always sent, in its own row: Accounting
 * leaves it as it is, and a complete selection that left it out would erase its row, so it would
 * go back to AVAILABLE when the challenge ends. It also takes its slot when the rows are counted.
 *
 * @param fresh every unit of the student as Accounting reports them now
 * @param shown the instances that were equipped when this screen read the inventory
 * @param selection the instances the student wants equipped
 */
export function onTopOfEquipped(
  fresh: readonly BackendEquipSummaryItem[],
  shown: EquipmentSelection,
  selection: EquipmentSelection,
): { items: BackendEquipSelectionItem[]; fits: boolean; gone: number } {
  const removed = new Set([...shown].filter(id => !selection.has(id)));
  const pickableNow = new Set(
    fresh.filter(item => PICKABLE_STATUSES.includes(item.status)).map(item => item.itemInstanceId),
  );
  const wanted = [...selection].filter(id => !shown.has(id));
  const added = wanted.filter(id => pickableNow.has(id));
  const equippedNow = fresh
    .filter(item => item.status === 'EQUIPPED')
    .map(item => item.itemInstanceId);
  const ids = new Set([...equippedNow.filter(id => !removed.has(id)), ...added]);
  const reserved = fresh.filter(item => item.status === 'RESERVED' && item.equippedRow);

  const fitById = new Map<string, ItemFit>();
  const pickable = fresh.filter(item => PICKABLE_STATUSES.includes(item.status));
  for (const stack of backendItemsToAccountingItems([...pickable, ...reserved])) {
    for (const id of unitIds(stack)) fitById.set(id, stack);
  }
  const rowById = new Map(fresh.map(item => [item.itemInstanceId, item.equippedRow ?? null]));
  const units: UnitToPlace[] = [];
  // A unit whose scope this screen does not know keeps the row Accounting has for it, so a save
  // never unequips it; without a row there is nowhere to send it.
  const strays: BackendEquipSelectionItem[] = [];
  for (const instanceId of ids) {
    const fit = fitById.get(instanceId);
    const row = rowById.get(instanceId) ?? null;
    if (fit && isEquippable(fit)) {
      units.push({ instanceId, scope: fit.scope, usableInExams: fit.usableInExams, row });
    } else if (row) {
      strays.push({ itemInstanceId: instanceId, row });
    }
  }
  // A unit in use never moves: it is placed in its own row, or sent as it is when this screen
  // does not know its scope or its row does not admit it.
  for (const item of reserved) {
    const fit = fitById.get(item.itemInstanceId);
    const row = item.equippedRow;
    if (!row) continue;
    if (fit && canEquipIn(fit, row)) {
      units.push({
        instanceId: item.itemInstanceId,
        scope: fit.scope,
        usableInExams: fit.usableInExams,
        row,
      });
    } else {
      strays.push({ itemInstanceId: item.itemInstanceId, row });
    }
  }
  const placed = selectionWithRows(units);
  return {
    items: placed ? [...placed, ...strays] : [],
    fits: placed !== null,
    gone: wanted.length - added.length,
  };
}

/**
 * The inventory after Accounting says which instances are equipped now: those become EQUIPPED
 * and an equipped one left out goes back to AVAILABLE. Reserved and consumed units do not change.
 */
export function withEquipped(
  items: readonly InventoryItemView[],
  equipped: readonly BackendEquipSelectionItem[],
): InventoryItemView[] {
  const on = new Set(equipped.map(item => item.itemInstanceId));
  return items.map(item => {
    if (!PICKABLE_STATUSES.includes(item.status)) return item;
    const status = on.has(item.itemInstanceId) ? 'EQUIPPED' : 'AVAILABLE';
    return status === item.status ? item : { ...item, status };
  });
}
