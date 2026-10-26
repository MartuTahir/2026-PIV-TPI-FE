import type { AccountingItem, ItemScope } from './accounting.models';

/**
 * Rows of the backpack. Each one takes the items of its scope and the general ones (`ALL`),
 * which fit anywhere. Accounting does not know rows: it only keeps which instances are
 * EQUIPPED, so the row of a general item is a choice of this screen.
 */
export type BagRow = 'PRACTICAL_ONLY' | 'THEORETICAL_ONLY' | 'NO_EXAMS';

export const BAG_ROWS: readonly BagRow[] = ['PRACTICAL_ONLY', 'THEORETICAL_ONLY', 'NO_EXAMS'];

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

/** Row chosen for each equipped instance, so a general item stays where it was put. */
export type RowPreferences = Readonly<Record<string, BagRow>>;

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

/** True when an item of `scope` can go in `row`: its own row, or any row for a general one. */
export function canEquipIn(scope: ItemScope, row: BagRow): boolean {
  return scope === 'ALL' || scope === row;
}

/** True when an item of `scope` has some row of the backpack. */
export function isEquippable(scope: ItemScope): boolean {
  return BAG_ROWS.some(row => canEquipIn(scope, row));
}

/**
 * True when units of these scopes fit the backpack at once: a row holds `SLOTS_PER_ROW` units, a
 * unit of a scope with a row goes only in it and a general one goes in any row with room, so the
 * backpack takes 9 units at most. A unit whose scope has no row (`OTHER`) fits nowhere. It only
 * asks whether some arrangement exists: where the student put each unit does not matter.
 */
export function fitsBackpack(scopes: readonly ItemScope[]): boolean {
  const perRow = new Map<BagRow, number>(BAG_ROWS.map(row => [row, 0]));
  let general = 0;
  for (const scope of scopes) {
    if (scope === 'ALL') {
      general++;
      continue;
    }
    const row = BAG_ROWS.find(candidate => candidate === scope);
    if (!row) return false;
    const used = (perRow.get(row) ?? 0) + 1;
    if (used > SLOTS_PER_ROW) return false;
    perRow.set(row, used);
  }
  const free = BAG_ROWS.reduce((sum, row) => sum + SLOTS_PER_ROW - (perRow.get(row) ?? 0), 0);
  return general <= free;
}

function emptyLayout(): Record<BagRow, (string | null)[]> {
  return {
    PRACTICAL_ONLY: Array<string | null>(SLOTS_PER_ROW).fill(null),
    THEORETICAL_ONLY: Array<string | null>(SLOTS_PER_ROW).fill(null),
    NO_EXAMS: Array<string | null>(SLOTS_PER_ROW).fill(null),
  };
}

function copy(layout: BagLayout): Record<BagRow, (string | null)[]> {
  return {
    PRACTICAL_ONLY: [...layout.PRACTICAL_ONLY],
    THEORETICAL_ONLY: [...layout.THEORETICAL_ONLY],
    NO_EXAMS: [...layout.NO_EXAMS],
  };
}

/** Rows to try for an item of `scope`: the preferred one first, then its own, then the rest. */
function candidateRows(scope: ItemScope, preferred?: BagRow): BagRow[] {
  const rows = BAG_ROWS.filter(row => canEquipIn(scope, row));
  return preferred && rows.includes(preferred)
    ? [preferred, ...rows.filter(row => row !== preferred)]
    : rows;
}

/**
 * Backpack drawn from what Accounting reports as EQUIPPED: each unit goes to its preferred row
 * when it is still free, otherwise to the first free row it fits. Units that do not fit anywhere
 * (equipped from elsewhere beyond the slots) are added after the last slot of a row they fit,
 * so nothing equipped is hidden.
 */
export function buildLayout(
  equipped: readonly AccountingItem[],
  preferences: RowPreferences = {},
): BagLayout {
  const layout = emptyLayout();
  for (const item of equipped) {
    for (const id of unitIds(item)) {
      const rows = candidateRows(item.scope, preferences[id]);
      const row = rows.find(r => layout[r].includes(null));
      if (row) {
        layout[row][layout[row].indexOf(null)] = id;
      } else {
        layout[rows[0] ?? 'NO_EXAMS'].push(id);
      }
    }
  }
  return layout;
}

/** Every instance placed in the backpack: the selection Accounting has to keep EQUIPPED. */
export function layoutSelection(layout: BagLayout): string[] {
  return BAG_ROWS.flatMap(row => layout[row].filter((id): id is string => id !== null));
}

/** Slot that holds an instance, if any. */
export function slotOf(layout: BagLayout, instanceId: string): BagSlot | null {
  for (const row of BAG_ROWS) {
    const index = layout[row].indexOf(instanceId);
    if (index >= 0) return { row, index };
  }
  return null;
}

/** First free slot an item of `scope` fits in, its own row first; `null` when there is none. */
export function firstFreeSlot(layout: BagLayout, scope: ItemScope): BagSlot | null {
  const own = BAG_ROWS.find(row => row === scope);
  for (const row of candidateRows(scope, own)) {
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

/** Row of each placed instance, to remember where the student put it. */
export function layoutPreferences(layout: BagLayout): Record<string, BagRow> {
  const preferences: Record<string, BagRow> = {};
  for (const row of BAG_ROWS) {
    for (const id of layout[row]) {
      if (id !== null) preferences[id] = row;
    }
  }
  return preferences;
}
