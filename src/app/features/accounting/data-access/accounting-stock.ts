import { AccountingItem, ITEM_SCOPE_SECTIONS, ScopedItems } from './accounting.models';

/**
 * Inventory helpers shared by the inventory views. Everything here is derived from what
 * Accounting returned and never stored.
 */

/** Total units of a list of items. */
export function countUnits(items: readonly AccountingItem[]): number {
  return items.reduce((total, item) => total + item.quantity, 0);
}

/** Items grouped by scope, in display order; scopes without items are left out. */
export function groupByScope(items: readonly AccountingItem[]): ScopedItems[] {
  return ITEM_SCOPE_SECTIONS.map(section => ({
    section,
    items: items.filter(item => item.scope === section.scope),
  })).filter(group => group.items.length > 0);
}

/** Most instances Accounting accepts in one selection (`EquipSelectionRequest`, `@Size(max = 50)`). */
export const MAX_EQUIPPED_INSTANCES = 50;

/** True when `item` is among `equipped`, the only items there is anything to unequip from. */
export function isEquipped(equipped: readonly AccountingItem[], item: AccountingItem): boolean {
  return equipped.some(candidate => candidate.id === item.id);
}

/** Every Accounting instance id grouped into `items`, in order and without repeats. */
export function instanceIdsOf(items: readonly AccountingItem[]): string[] {
  return [...new Set(items.flatMap(item => item.instanceIds ?? []))];
}

/**
 * One unit of `item`: the instance an equip or unequip acts on, so a click never moves
 * every unit of a group at once. `undefined` when the item carries no instance id.
 */
export function oneUnitOf(item: AccountingItem): string | undefined {
  return item.instanceIds?.[0];
}

/**
 * Complete equipment selection after equipping `instanceId`: Accounting replaces the whole
 * selection, so the request lists what is already equipped plus the new instance.
 */
export function selectionWith(equipped: readonly AccountingItem[], instanceId: string): string[] {
  const current = instanceIdsOf(equipped);
  return current.includes(instanceId) ? current : [...current, instanceId];
}

/** Complete equipment selection after unequipping `instanceId`. */
export function selectionWithout(
  equipped: readonly AccountingItem[],
  instanceId: string,
): string[] {
  return instanceIdsOf(equipped).filter(id => id !== instanceId);
}

/** Items whose name contains `query`, ignoring case and surrounding spaces. */
export function filterByName(items: readonly AccountingItem[], query: string): AccountingItem[] {
  const needle = query.trim().toLowerCase();
  return needle === ''
    ? [...items]
    : items.filter(item => item.name.toLowerCase().includes(needle));
}
