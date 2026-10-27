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
  rowsOf,
  selectionWithRows,
  SLOTS_PER_ROW,
  unitIds,
  type BagRow,
  type UnitToPlace,
} from '../../../accounting/data-access/equip-layout';
import type { InventoryItemView } from './inventory.models';

/**
 * Equipment rules of the Roadmap inventory. The rules are the ones of the backpack of Accounting
 * (rows by scope, at most nine units), read from its own code so both screens always agree.
 *
 * The student picks units into a selection and the whole selection is saved at once: Accounting
 * keeps EQUIPPED exactly the instances it is given, each in its row. The team shows the row of
 * each item and lets the student move a general one between Prácticos and Teóricos; a unit they
 * did not move keeps the row Accounting has for it and a new one takes the first free row.
 */

/** Type of challenge the student equips for, named after its scope; `ANY` shows every item. */
export type EquipmentFilter = 'ANY' | 'PRACTICAL_ONLY' | 'THEORETICAL_ONLY' | 'NO_EXAMS';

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
    isEquippable(stack.scope),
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
    stack => !isEquippable(stack.scope),
  );
}

/** Instances that are equipped now. */
export function equippedIds(items: readonly InventoryItemView[]): EquipmentSelection {
  return new Set(items.filter(item => item.status === 'EQUIPPED').map(item => item.itemInstanceId));
}

/** True when an item is used in a challenge of this type: it can go in the row of that type. */
export function fitsFilter(stack: AccountingItem, filter: EquipmentFilter): boolean {
  return filter === 'ANY' || canEquipIn(stack.scope, rowsOf(filter)[0]);
}

/** Units of an item that are picked. */
export function pickedUnits(stack: AccountingItem, selection: EquipmentSelection): number {
  return unitIds(stack).filter(id => selection.has(id)).length;
}

/**
 * Scopes of the picked units, for the nine-unit limit. It counts every picked unit, also those
 * the screen does not show for the chosen type of challenge. A picked id that is not an item
 * of the list (a unit whose scope has no row) is left out so it never blocks the others.
 */
function pickedScopes(
  selection: EquipmentSelection,
  stacks: readonly AccountingItem[],
): ItemScope[] {
  const scopeById = new Map<string, ItemScope>();
  for (const stack of stacks) {
    for (const id of unitIds(stack)) scopeById.set(id, stack.scope);
  }
  return [...selection].flatMap(id => {
    const scope = scopeById.get(id);
    return scope ? [scope] : [];
  });
}

/** True when one more unit of the item can be picked: it has one left and the backpack has room. */
export function canPickMore(
  stack: AccountingItem,
  selection: EquipmentSelection,
  stacks: readonly AccountingItem[],
): boolean {
  return (
    pickedUnits(stack, selection) < unitIds(stack).length &&
    fitsBackpack([...pickedScopes(selection, stacks), stack.scope])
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
): boolean {
  return pickedUnits(stack, selection) > 0 && !canPickMore(stack, selection, stacks);
}

/**
 * True when there are units left to pick but none of them fits: the student has to take one out
 * first. Having picked everything they own is not a full backpack.
 */
export function isBackpackFull(
  selection: EquipmentSelection,
  stacks: readonly AccountingItem[],
): boolean {
  const hasUnitsLeft = stacks.some(stack => pickedUnits(stack, selection) < unitIds(stack).length);
  return hasUnitsLeft && !stacks.some(stack => canPickMore(stack, selection, stacks));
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
): { selection: EquipmentSelection; blocked: boolean } {
  const units = unitIds(stack);
  if (canPickMore(stack, selection, stacks)) {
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

/**
 * Rows the student chose on this screen, by instance id. Only units they moved or added with a
 * choice are listed: the rest keep the row Accounting has for them.
 */
export type RowChoices = ReadonlyMap<string, BagRow>;

/** A unit to place: one the student moved loses its row and asks for the chosen one. */
function toPlace(
  instanceId: string,
  scope: ItemScope,
  row: BagRow | null,
  choices: RowChoices,
): UnitToPlace {
  const chosen = choices.get(instanceId);
  return chosen && chosen !== row
    ? { instanceId, scope, row: null, preferred: chosen }
    : { instanceId, scope, row };
}

/**
 * Row each picked unit would be saved in, the same placement the save makes (`selectionWithRows`)
 * from the rows Accounting keeps and the choices of the student, so the team can show it.
 * `null` when the picked units do not fit.
 *
 * @param stacks items that can be equipped, with their units
 * @param selection the picked instances
 * @param rows row Accounting keeps for each equipped instance
 * @param choices rows the student chose here
 */
export function teamRows(
  stacks: readonly AccountingItem[],
  selection: EquipmentSelection,
  rows: ReadonlyMap<string, BagRow>,
  choices: RowChoices,
): ReadonlyMap<string, BagRow> | null {
  const units = stacks.flatMap(stack =>
    unitIds(stack)
      .filter(id => selection.has(id))
      .map(id => toPlace(id, stack.scope, rows.get(id) ?? null, choices)),
  );
  const placed = selectionWithRows(units);
  return placed ? new Map(placed.map(item => [item.itemInstanceId, item.row])) : null;
}

/** Row all the picked units of an item share, or `null` when they are in different rows. */
export function sharedRow(
  stack: AccountingItem,
  selection: EquipmentSelection,
  placement: ReadonlyMap<string, BagRow>,
): BagRow | null {
  const rows = new Set(
    unitIds(stack)
      .filter(id => selection.has(id))
      .map(id => placement.get(id)),
  );
  const [only] = rows;
  return rows.size === 1 && only ? only : null;
}

/**
 * True when every picked unit of an item can move to `row`: the row admits the item and has a
 * free slot for each of its units that is not there yet.
 */
export function canMoveTo(
  stack: AccountingItem,
  selection: EquipmentSelection,
  placement: ReadonlyMap<string, BagRow>,
  row: BagRow,
): boolean {
  if (!canEquipIn(stack.scope, row)) return false;
  const picked = unitIds(stack).filter(id => selection.has(id));
  const moving = picked.filter(id => placement.get(id) !== row).length;
  const used = [...placement.values()].filter(placed => placed === row).length;
  return used + moving <= SLOTS_PER_ROW;
}

/** The choices with every picked unit of an item sent to `row`. */
export function chooseRow(
  stack: AccountingItem,
  selection: EquipmentSelection,
  choices: RowChoices,
  row: BagRow,
): RowChoices {
  const next = new Map(choices);
  for (const id of unitIds(stack)) {
    if (selection.has(id)) next.set(id, row);
  }
  return next;
}

/** True when some choice would move a unit away from the row Accounting keeps for it. */
export function movesSomething(
  selection: EquipmentSelection,
  rows: ReadonlyMap<string, BagRow>,
  choices: RowChoices,
): boolean {
  return [...choices].some(([id, row]) => selection.has(id) && rows.get(id) !== row);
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
 * @param fresh every unit of the student as Accounting reports them now
 * @param shown the instances that were equipped when this screen read the inventory
 * @param selection the instances the student wants equipped
 * @param choices rows the student chose here; a unit whose choice differs from its row moves
 */
export function onTopOfEquipped(
  fresh: readonly BackendEquipSummaryItem[],
  shown: EquipmentSelection,
  selection: EquipmentSelection,
  choices: RowChoices = new Map(),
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

  const scopeById = new Map<string, ItemScope>();
  const pickable = fresh.filter(item => PICKABLE_STATUSES.includes(item.status));
  for (const stack of backendItemsToAccountingItems(pickable)) {
    for (const id of unitIds(stack)) scopeById.set(id, stack.scope);
  }
  const rowById = new Map(fresh.map(item => [item.itemInstanceId, item.equippedRow ?? null]));
  const units: UnitToPlace[] = [];
  // A unit whose scope this screen does not know keeps the row Accounting has for it, so a save
  // never unequips it; without a row there is nowhere to send it.
  const strays: BackendEquipSelectionItem[] = [];
  for (const instanceId of ids) {
    const scope = scopeById.get(instanceId);
    const row = rowById.get(instanceId) ?? null;
    if (scope && isEquippable(scope)) {
      units.push(toPlace(instanceId, scope, row, choices));
    } else if (row) {
      strays.push({ itemInstanceId: instanceId, row });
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
