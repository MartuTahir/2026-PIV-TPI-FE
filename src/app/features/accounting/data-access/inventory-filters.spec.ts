import type { AccountingItem } from './accounting.models';
import {
  NO_INVENTORY_FILTERS,
  countFreeBy,
  filterInventory,
  hasInventoryFilters,
  kindOf,
  sortInventory,
} from './inventory-filters';
import type { InventoryEntry } from './inventory-filters';

describe('inventory filters', () => {
  const entry = (name: string, item: Partial<AccountingItem> = {}, free = 1): InventoryEntry => ({
    item: {
      id: name,
      name,
      art: { kind: 'chest', tier: 1 },
      scope: 'ALL',
      quantity: free,
      ...item,
    },
    free: Array.from({ length: free }, (_, i) => `${name}#${i}`),
  });
  const names = (entries: readonly InventoryEntry[]): string[] => entries.map(e => e.item.name);

  const shield = entry('Escudo', { kind: 'SHIELD', scope: 'PRACTICAL_ONLY', remainingUses: 2 }, 3);
  const life = entry('Vida extra', { kind: 'LIFE', scope: 'THEORETICAL_ONLY' });
  const boost = entry('Boost de XP', { kind: 'BOOST_XP', remainingUses: 1, maxCharges: 3 }, 2);
  const mystery = entry('Misterio', { kind: 'NEW_THING' });
  const all = [shield, life, boost, mystery];
  const fitsAnywhere = (): boolean => true;

  it('reads a missing or unknown type as "other"', () => {
    expect(kindOf(shield.item)).toBe('SHIELD');
    expect(kindOf(mystery.item)).toBe('OTHER');
    expect(kindOf(entry('Sin tipo').item)).toBe('OTHER');
  });

  it('keeps everything while no filter is on', () => {
    expect(hasInventoryFilters(NO_INVENTORY_FILTERS)).toBe(false);
    expect(names(filterInventory(all, NO_INVENTORY_FILTERS, fitsAnywhere))).toEqual(names(all));
  });

  it('searches by name ignoring case and spaces', () => {
    const filters = { ...NO_INVENTORY_FILTERS, query: '  esCUDO ' };

    expect(hasInventoryFilters(filters)).toBe(true);
    expect(names(filterInventory(all, filters, fitsAnywhere))).toEqual(['Escudo']);
  });

  it('keeps the items of any of the picked scopes and types', () => {
    const scopes = { ...NO_INVENTORY_FILTERS, scopes: ['ALL', 'THEORETICAL_ONLY'] };
    const kinds = { ...NO_INVENTORY_FILTERS, kinds: ['SHIELD', 'OTHER'] };

    expect(names(filterInventory(all, scopes, fitsAnywhere))).toEqual([
      'Vida extra',
      'Boost de XP',
      'Misterio',
    ]);
    expect(names(filterInventory(all, kinds, fitsAnywhere))).toEqual(['Escudo', 'Misterio']);
  });

  it('combines the filters and keeps only what fits the backpack now when asked', () => {
    const filters = { ...NO_INVENTORY_FILTERS, kinds: ['SHIELD', 'LIFE'], fitsNow: true };
    const onlyPractical = (scope: string): boolean => scope === 'PRACTICAL_ONLY';

    expect(names(filterInventory(all, filters, onlyPractical))).toEqual(['Escudo']);
  });

  it('orders by name, by free units or by the fewest uses left', () => {
    expect(names(sortInventory(all, 'name'))).toEqual([
      'Boost de XP',
      'Escudo',
      'Misterio',
      'Vida extra',
    ]);
    expect(names(sortInventory(all, 'units'))).toEqual([
      'Escudo',
      'Boost de XP',
      'Misterio',
      'Vida extra',
    ]);
    expect(names(sortInventory(all, 'usesLeft'))).toEqual([
      'Boost de XP',
      'Misterio',
      'Vida extra',
      'Escudo',
    ]);
    expect(names(all)).toEqual(['Escudo', 'Vida extra', 'Boost de XP', 'Misterio']);
  });

  it('orders by challenge type: practical, theoretical, then exercises-only and general together', () => {
    const exercisesOnly = entry('Ejercicio', { scope: 'NO_EXAMS' });
    const unknown = entry('Antiguo', { scope: 'OTHER' });

    expect(names(sortInventory([...all, exercisesOnly, unknown], 'scope'))).toEqual([
      'Escudo',
      'Vida extra',
      'Boost de XP',
      'Ejercicio',
      'Misterio',
      'Antiguo',
    ]);
  });

  it('counts the free units of each value', () => {
    const byKind = countFreeBy(all, kindOf);

    expect(byKind.get('SHIELD')).toBe(3);
    expect(byKind.get('BOOST_XP')).toBe(2);
    expect(byKind.get('OTHER')).toBe(1);
    expect(countFreeBy(all, item => item.scope).get('ALL')).toBe(3);
  });
});
