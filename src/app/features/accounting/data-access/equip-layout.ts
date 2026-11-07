import {
  BACKEND_EQUIPMENT_ROWS,
  type BackendEquipSelectionItem,
  type BackendEquipmentRow,
} from './accounting-http/backend-accounting.dto';
import type { AccountingItem, CourseAccounting, ItemScope } from './accounting.models';

/**
 * Rows of the backpack, as Accounting names them (`EquipmentRow`, tpi-accounting#395). The row a
 * unit is equipped in decides which challenges use it, so Accounting keeps it: this screen only
 * draws it and sends it back.
 */
export type BagRow = BackendEquipmentRow;

export const BAG_ROWS: readonly BagRow[] = BACKEND_EQUIPMENT_ROWS;

/**
 * Rows each scope admits, the same rule as Accounting `EquipmentRow.admits`: a general item goes
 * to Prácticos or Teóricos, a scoped one only to its row, and the third row takes only the items
 * of any challenge that is not an exam.
 */
const ROWS_OF_SCOPE: Readonly<Record<ItemScope, readonly BagRow[]>> = {
  ALL: ['PRACTICAL', 'THEORETICAL'],
  PRACTICAL_ONLY: ['PRACTICAL'],
  THEORETICAL_ONLY: ['THEORETICAL'],
  NO_EXAMS: ['EXERCISES_ONLY'],
};

/**
 * Scope whose section names each row on screen. A row is not a scope anymore, but the student
 * keeps reading the same names: Prácticos, Teóricos and the one of the third row.
 */
const SCOPE_OF_ROW: Readonly<Record<BagRow, ItemScope>> = {
  PRACTICAL: 'PRACTICAL_ONLY',
  THEORETICAL: 'THEORETICAL_ONLY',
  EXERCISES_ONLY: 'NO_EXAMS',
};

/**
 * Effects of the items a student can equip, as Mercado sends them in `item_effect`
 * (`ItemConfirmedPayloadDto.effectCodeFor`; lives are credited, not equipped). No service a
 * student can call lists them, so this is the one place to add a new effect.
 */
export const EQUIPPABLE_EFFECTS = ['ABSORB_FAILURE', 'BOOST_XP', 'BOOST_COINS'] as const;

/**
 * Slots of each row, one unit of an item per slot: one per effect, since a challenge reserves at
 * most one equipped item of each effect (Accounting `ChallengeItemSelector`). The help of the
 * suitcase reads it too, so a new effect grows both.
 */
export const SLOTS_PER_ROW = EQUIPPABLE_EFFECTS.length;

/** Instance id in each slot of each row; `null` is a free slot. */
export type BagLayout = Readonly<Record<BagRow, readonly (string | null)[]>>;

/** A slot of the backpack. */
export interface BagSlot {
  row: BagRow;
  index: number;
}

/**
 * Instance ids of the units grouped into an item. Items built without them (test data) get
 * stable made-up ids so each unit still has its own slot.
 */
export function unitIds(item: AccountingItem): string[] {
  return item.instanceIds?.length
    ? [...item.instanceIds]
    : Array.from({ length: item.quantity }, (_, i) => `${item.id}#${i}`);
}

/** Rows an item of `scope` can go in, in the order a free slot is looked for. */
export function rowsOf(scope: ItemScope): readonly BagRow[] {
  // The scope comes from the wire: one this screen does not know yet has no row.
  return (ROWS_OF_SCOPE as Partial<Record<string, readonly BagRow[]>>)[scope] ?? [];
}

/** Scope whose section names `row` on screen. */
export function scopeOfRow(row: BagRow): ItemScope {
  return SCOPE_OF_ROW[row];
}

/** True when an item of `scope` can go in `row`. */
export function canEquipIn(scope: ItemScope, row: BagRow): boolean {
  return rowsOf(scope).includes(row);
}

/** True when an item of `scope` has some row of the backpack. */
export function isEquippable(scope: ItemScope): boolean {
  return rowsOf(scope).length > 0;
}

/**
 * True when units of these scopes fit the backpack at once: a row holds `SLOTS_PER_ROW` units, a
 * unit with a single row goes only in it and a general one takes any slot left in Prácticos or
 * Teóricos, never in the third row. A unit whose scope has no row fits nowhere. It only
 * asks whether some arrangement exists: where the student put each unit does not matter.
 */
export function fitsBackpack(scopes: readonly ItemScope[]): boolean {
  const perRow = new Map<BagRow, number>(BAG_ROWS.map(row => [row, 0]));
  let general = 0;
  for (const scope of scopes) {
    const rows = rowsOf(scope);
    if (rows.length === 0) return false;
    if (rows.length > 1) {
      general++;
      continue;
    }
    const used = (perRow.get(rows[0]) ?? 0) + 1;
    if (used > SLOTS_PER_ROW) return false;
    perRow.set(rows[0], used);
  }
  const free = ROWS_OF_SCOPE.ALL.reduce(
    (sum, row) => sum + SLOTS_PER_ROW - (perRow.get(row) ?? 0),
    0,
  );
  return general <= free;
}

function emptyLayout(): Record<BagRow, (string | null)[]> {
  return {
    PRACTICAL: Array<string | null>(SLOTS_PER_ROW).fill(null),
    THEORETICAL: Array<string | null>(SLOTS_PER_ROW).fill(null),
    EXERCISES_ONLY: Array<string | null>(SLOTS_PER_ROW).fill(null),
  };
}

function copy(layout: BagLayout): Record<BagRow, (string | null)[]> {
  return {
    PRACTICAL: [...layout.PRACTICAL],
    THEORETICAL: [...layout.THEORETICAL],
    EXERCISES_ONLY: [...layout.EXERCISES_ONLY],
  };
}

/**
 * Backpack drawn from the row Accounting keeps for each unit (`equipped_row`). A unit
 * that came without a row is not placed: Accounting no longer knows where it goes, so the backpack
 * does not guess. Units beyond the slots of their row (equipped from elsewhere) are added after the
 * last slot, so nothing equipped is hidden.
 *
 * Accounting keeps the row of a unit, not its slot. With `previous`, the backpack drawn before, a
 * unit still in the same row keeps its slot, so a challenge that starts or ends never moves the
 * others; the rest take the free slots left.
 */
export function buildLayout(placed: readonly AccountingItem[], previous?: BagLayout): BagLayout {
  const layout = emptyLayout();
  const pending: { id: string; row: BagRow }[] = [];
  for (const item of placed) {
    for (const id of unitIds(item)) {
      const row = item.instanceRows?.[id];
      // A row the screen does not know (it also arrives in the answer of the save) has no slots.
      if (!row || !BAG_ROWS.includes(row)) continue;
      const before = previous?.[row].indexOf(id) ?? -1;
      if (before >= 0 && before < SLOTS_PER_ROW && layout[row][before] === null) {
        layout[row][before] = id;
      } else {
        pending.push({ id, row });
      }
    }
  }
  for (const { id, row } of pending) {
    const free = layout[row].indexOf(null);
    if (free >= 0) {
      layout[row][free] = id;
    } else {
      layout[row].push(id);
    }
  }
  return layout;
}

/**
 * Items that take a slot of the backpack: the equipped ones and the ones in use in a challenge,
 * which keep their slot and go back to it. The equipped come first, so without an earlier backpack
 * a unit in use never pushes an equipped one out of its slot.
 */
export function backpackItems(
  course: Pick<CourseAccounting, 'equippedItems' | 'reservedItems'>,
): AccountingItem[] {
  return [...course.equippedItems, ...course.reservedItems];
}

/** True when a row holds more units than its slots, because they were equipped from elsewhere. */
export function isOverflowing(layout: BagLayout): boolean {
  return BAG_ROWS.some(row => layout[row].length > SLOTS_PER_ROW);
}

/** Every instance placed in the backpack, in row order. */
export function layoutIds(layout: BagLayout): string[] {
  return BAG_ROWS.flatMap(row => layout[row].filter((id): id is string => id !== null));
}

/**
 * The selection Accounting has to keep: every placed instance with its row, also those in use in
 * a challenge, which it leaves as they are. It is the complete selection, so an instance left out
 * is unequipped.
 */
export function layoutSelection(layout: BagLayout): BackendEquipSelectionItem[] {
  return BAG_ROWS.flatMap(row =>
    layout[row]
      .filter((id): id is string => id !== null)
      .map(itemInstanceId => ({ itemInstanceId, row })),
  );
}

/** Slot that holds an instance, if any. */
export function slotOf(layout: BagLayout, instanceId: string): BagSlot | null {
  for (const row of BAG_ROWS) {
    const index = layout[row].indexOf(instanceId);
    if (index >= 0) return { row, index };
  }
  return null;
}

/** First free slot an item of `scope` fits in, in the order of its rows; `null` when there is none. */
export function firstFreeSlot(layout: BagLayout, scope: ItemScope): BagSlot | null {
  for (const row of rowsOf(scope)) {
    const index = layout[row].indexOf(null);
    if (index >= 0) return { row, index };
  }
  return null;
}

/**
 * Free slot of the row of `slot`, starting at it and going on to the right, then from the start
 * of the row; `null` when the row is full. Lets a chosen slot keep taking items one after another.
 */
export function freeSlotFrom(layout: BagLayout, slot: BagSlot): BagSlot | null {
  const cells = layout[slot.row];
  for (let step = 0; step < cells.length; step++) {
    const index = (slot.index + step) % cells.length;
    if (cells[index] === null) return { row: slot.row, index };
  }
  return null;
}

/**
 * Puts an instance in a slot. It must fit the row and the slot must be free (or hold the same
 * instance); an instance already in another slot moves. Returns `null` when it cannot go there.
 */
export function placeUnit(
  layout: BagLayout,
  instanceId: string,
  scope: ItemScope,
  slot: BagSlot,
): BagLayout | null {
  const current = layout[slot.row][slot.index];
  if (!canEquipIn(scope, slot.row) || current === undefined) return null;
  if (current !== null && current !== instanceId) return null;
  const next = copy(removeUnit(layout, instanceId));
  next[slot.row][slot.index] = instanceId;
  return next;
}

/** Frees the slot of an instance; a slot beyond the row size disappears with it. */
export function removeUnit(layout: BagLayout, instanceId: string): BagLayout {
  const next = copy(layout);
  for (const row of BAG_ROWS) {
    const index = next[row].indexOf(instanceId);
    if (index < 0) continue;
    if (index < SLOTS_PER_ROW) {
      next[row][index] = null;
    } else {
      next[row].splice(index, 1);
    }
  }
  return next;
}

/** One unit of a selection built without rows, with the row it already has, if any. */
export interface UnitToPlace {
  instanceId: string;
  scope: ItemScope;
  /** Row Accounting already keeps for the unit; it stays there while the row admits it. */
  row?: BagRow | null;
}

/**
 * Rows for a selection made on a screen that does not show rows (the Roadmap inventory). A unit
 * that already has a row its scope admits keeps it, even beyond the slots of that row: the save
 * must not move what the student did not touch, and taking units out must always go through. A
 * unit without one (added here) takes the first free slot of its rows, Prácticos before Teóricos
 * for a general item, after the units that keep theirs. Units with a single row are placed before
 * the general ones, which take what is left, like `fitsBackpack` counts them: otherwise a general
 * item could take the last slot of a row a scoped item needs. Returns `null` when some unit
 * without a row finds no free slot.
 */
export function selectionWithRows(
  units: readonly UnitToPlace[],
): BackendEquipSelectionItem[] | null {
  const layout = emptyLayout();
  const kept: BackendEquipSelectionItem[] = [];
  const pending: UnitToPlace[] = [];
  for (const unit of units) {
    if (unit.row && canEquipIn(unit.scope, unit.row)) {
      const free = layout[unit.row].indexOf(null);
      if (free >= 0) {
        layout[unit.row][free] = unit.instanceId;
      } else {
        layout[unit.row].push(unit.instanceId);
      }
      kept.push({ itemInstanceId: unit.instanceId, row: unit.row });
    } else {
      pending.push(unit);
    }
  }
  const rowOf = new Map<string, BagRow>();
  const scopedFirst = [
    ...pending.filter(unit => rowsOf(unit.scope).length === 1),
    ...pending.filter(unit => rowsOf(unit.scope).length !== 1),
  ];
  for (const unit of scopedFirst) {
    const slot = firstFreeSlot(layout, unit.scope);
    if (!slot) return null;
    layout[slot.row][slot.index] = unit.instanceId;
    rowOf.set(unit.instanceId, slot.row);
  }
  const placed = pending.map(unit => ({
    itemInstanceId: unit.instanceId,
    // Every pending unit got a slot above, or the function already answered null.
    row: rowOf.get(unit.instanceId)!,
  }));
  return [...kept, ...placed];
}
