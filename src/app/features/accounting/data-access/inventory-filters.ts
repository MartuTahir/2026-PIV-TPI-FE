import type { AccountingItem, ItemScope } from './accounting.models';
import { compareText } from '../../../core/format';

/**
 * Filters of the available items of the inventory. Everything here works on what Accounting
 * returned and is recomputed on every change, never stored.
 */

/** Item types the inventory names, as Accounting reports them (`itemType`). */
export const ITEM_KINDS = [
  'SHIELD',
  'LIFE',
  'BOOST_XP',
  'BOOST_COINS',
  'STREAK_FREEZE',
  'LOOT_CHEST',
] as const;

export type ItemKind = (typeof ITEM_KINDS)[number];

/** Type of an item missing or not known yet by this screen, so it is still shown and counted. */
export const OTHER_KIND = 'OTHER';

/** Types offered as filter chips: every known one, then the rest together. */
export const FILTER_KINDS: readonly string[] = [...ITEM_KINDS, OTHER_KIND];

/** Scopes left out of the filter chips; their items are still listed. */
export const UNFILTERED_SCOPES: readonly ItemScope[] = ['NO_EXAMS'];

function isKnownKind(kind: string | undefined): kind is ItemKind {
  return ITEM_KINDS.some(known => known === kind);
}

/** Orders of the available items. */
export const INVENTORY_SORTS = ['name', 'units', 'usesLeft', 'scope'] as const;
export type InventorySort = (typeof INVENTORY_SORTS)[number];

/** Order of the challenge types: practical, then theoretical, then accessories and the general
 * items together (they share one colour), then any unknown scope. */
const SCOPE_ORDER: Readonly<Record<ItemScope, number>> = {
  PRACTICAL_ONLY: 0,
  THEORETICAL_ONLY: 1,
  NO_EXAMS: 2,
  ALL: 2,
  OTHER: 3,
};

/** What the student narrowed the available items to; an empty list does not filter. */
export interface InventoryFilters {
  query: string;
  scopes: readonly string[];
  kinds: readonly string[];
  /** Only items with a free slot of the backpack they fit in. */
  fitsNow: boolean;
}

export const NO_INVENTORY_FILTERS: InventoryFilters = {
  query: '',
  scopes: [],
  kinds: [],
  fitsNow: false,
};

/** One item of the stock with its units that are not in the backpack. */
export interface InventoryEntry {
  item: AccountingItem;
  free: readonly unknown[];
}

/**
 * Type of an item, as a filter value.
 * @param item item of the inventory
 * @returns its Accounting type, or `OTHER` when it is missing or unknown
 */
export function kindOf(item: AccountingItem): string {
  return isKnownKind(item.kind) ? item.kind : OTHER_KIND;
}

/**
 * Whether any filter is on, so "Limpiar filtros" has something to clear.
 * @param filters filters of the inventory
 * @returns `true` when one of them narrows the items
 */
export function hasInventoryFilters(filters: InventoryFilters): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.scopes.length > 0 ||
    filters.kinds.length > 0 ||
    filters.fitsNow
  );
}

/**
 * Entries that pass every filter: name search, scope, type and room in the backpack.
 * @param entries available items
 * @param filters filters of the inventory
 * @param fits whether an item of a scope has a free slot now
 * @returns the entries left, in the same order
 */
export function filterInventory<T extends InventoryEntry>(
  entries: readonly T[],
  filters: InventoryFilters,
  fits: (scope: ItemScope) => boolean,
): T[] {
  const needle = filters.query.trim().toLowerCase();
  return entries.filter(
    ({ item }) =>
      (needle === '' || item.name.toLowerCase().includes(needle)) &&
      (filters.scopes.length === 0 || filters.scopes.includes(item.scope)) &&
      (filters.kinds.length === 0 || filters.kinds.includes(kindOf(item))) &&
      (!filters.fitsNow || fits(item.scope)),
  );
}

/** Uses left of an item: its charges, or one for an item used once. */
function usesLeft(item: AccountingItem): number {
  return item.remainingUses ?? 1;
}

/**
 * Entries in the order the student picked; ties keep the alphabetical order.
 * @param entries entries to order
 * @param sort `name` (A to Z), `units` (most free units first), `usesLeft` (fewest uses left
 *   first, to spend the items already started) or `scope` (practical, theoretical, then
 *   accessories and general items)
 * @param locale locale that orders the names; the default language when omitted
 * @returns a new ordered list
 */
export function sortInventory<T extends InventoryEntry>(
  entries: readonly T[],
  sort: InventorySort,
  locale?: string,
): T[] {
  const byName = (a: T, b: T): number => compareText(a.item.name, b.item.name, locale);
  const compare: Record<InventorySort, (a: T, b: T) => number> = {
    name: byName,
    units: (a, b) => b.free.length - a.free.length || byName(a, b),
    usesLeft: (a, b) => usesLeft(a.item) - usesLeft(b.item) || byName(a, b),
    scope: (a, b) => SCOPE_ORDER[a.item.scope] - SCOPE_ORDER[b.item.scope] || byName(a, b),
  };
  return [...entries].sort(compare[sort]);
}

/**
 * Free units of each value of a key, e.g. of each scope or type.
 * @param entries available items
 * @param key value of an item to count by
 * @returns units by value
 */
export function countFreeBy(
  entries: readonly InventoryEntry[],
  key: (item: AccountingItem) => string,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const value = key(entry.item);
    counts.set(value, (counts.get(value) ?? 0) + entry.free.length);
  }
  return counts;
}
