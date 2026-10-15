import {
  countUnits,
  filterByName,
  groupByScope,
  instanceIdsOf,
  isEquipped,
  oneUnitOf,
  selectionWith,
  selectionWithout,
} from './accounting-stock';
import { AccountingItem } from './accounting.models';

describe('accounting stock', () => {
  const shield: AccountingItem = {
    id: 'shield',
    scope: 'ALL',
    name: 'Escudo',
    art: { kind: 'shield', tier: 2 },
    quantity: 2,
  };
  const book: AccountingItem = {
    id: 'book',
    scope: 'THEORETICAL_ONLY',
    name: 'Libro',
    art: { kind: 'chest', tier: 1 },
    quantity: 1,
  };
  const mystery: AccountingItem = {
    id: 'mystery',
    scope: 'NO_EXAMS',
    name: 'Misterio',
    art: { kind: 'chest', tier: 1 },
    quantity: 1,
  };

  it('counts every unit of a list', () => {
    expect(countUnits([shield, book])).toBe(3);
    expect(countUnits([])).toBe(0);
  });

  it('groups by scope in display order, leaving out empty scopes', () => {
    const groups = groupByScope([mystery, book, shield]);

    expect(groups.map(g => [g.section.scope, g.items.map(i => i.id)])).toEqual([
      ['ALL', ['shield']],
      ['THEORETICAL_ONLY', ['book']],
      ['NO_EXAMS', ['mystery']],
    ]);
  });

  it('keeps the items of an unknown scope in a group of their own, last', () => {
    const other: AccountingItem = { ...mystery, id: 'other', scope: 'OTHER' };

    expect(groupByScope([other, shield]).map(g => g.section.scope)).toEqual(['ALL', 'OTHER']);
  });

  it('filters by name ignoring case and spaces', () => {
    expect(filterByName([shield, book], '  esc ').map(i => i.id)).toEqual(['shield']);
    expect(filterByName([shield, book], '').map(i => i.id)).toEqual(['shield', 'book']);
  });

  describe('equipment selection', () => {
    const equippedShield: AccountingItem = { ...shield, instanceIds: ['s-1', 's-2'] };
    const equippedBook: AccountingItem = { ...book, instanceIds: ['b-1'] };

    it('lists every instance id of the equipped items once', () => {
      expect(
        instanceIdsOf([equippedShield, equippedBook, { ...book, instanceIds: ['b-1'] }]),
      ).toEqual(['s-1', 's-2', 'b-1']);
      expect(instanceIdsOf([shield])).toEqual([]);
    });

    it('tells whether an item is among the equipped ones', () => {
      expect(isEquipped([equippedShield], shield)).toBe(true);
      expect(isEquipped([equippedShield], book)).toBe(false);
    });

    it('acts on one unit of a group, never on all of them', () => {
      expect(oneUnitOf(equippedShield)).toBe('s-1');
      expect(oneUnitOf(shield)).toBeUndefined();
    });

    it('adds the new instance to the complete selection', () => {
      expect(selectionWith([equippedShield], 'b-9')).toEqual(['s-1', 's-2', 'b-9']);
    });

    it('does not repeat an instance that is already equipped', () => {
      expect(selectionWith([equippedShield], 's-2')).toEqual(['s-1', 's-2']);
    });

    it('removes only the given instance from the complete selection', () => {
      expect(selectionWithout([equippedShield, equippedBook], 's-1')).toEqual(['s-2', 'b-1']);
      expect(selectionWithout([equippedBook], 'b-1')).toEqual([]);
    });
  });
});
