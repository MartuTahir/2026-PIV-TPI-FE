import type { AccountingItem, ItemScope } from './accounting.models';
import {
  buildLayout,
  canEquipIn,
  firstFreeSlot,
  fitsBackpack,
  freeSlotFrom,
  isEquippable,
  layoutPreferences,
  layoutSelection,
  placeUnit,
  removeUnit,
  slotOf,
  unitIds,
} from './equip-layout';

const item = (id: string, scope: ItemScope, instanceIds: string[]): AccountingItem => ({
  id,
  name: id,
  art: { kind: 'chest', tier: 1 },
  scope,
  quantity: instanceIds.length,
  instanceIds,
});

describe('equip layout', () => {
  it('finds the next free slot of a row from a chosen one, wrapping to its start', () => {
    const layout = buildLayout([item('p', 'PRACTICAL_ONLY', ['p1', 'p2'])]);
    const full = buildLayout([item('p', 'PRACTICAL_ONLY', ['p1', 'p2', 'p3'])]);

    expect(freeSlotFrom(layout, { row: 'PRACTICAL_ONLY', index: 0 })).toEqual({
      row: 'PRACTICAL_ONLY',
      index: 2,
    });
    expect(freeSlotFrom(layout, { row: 'THEORETICAL_ONLY', index: 1 })).toEqual({
      row: 'THEORETICAL_ONLY',
      index: 1,
    });
    expect(freeSlotFrom(full, { row: 'PRACTICAL_ONLY', index: 1 })).toBe(null);
  });

  it('lets general items go in any row and the rest only in their own', () => {
    expect(canEquipIn('ALL', 'NO_EXAMS')).toBe(true);
    expect(canEquipIn('PRACTICAL_ONLY', 'PRACTICAL_ONLY')).toBe(true);
    expect(canEquipIn('PRACTICAL_ONLY', 'THEORETICAL_ONLY')).toBe(false);
    expect(isEquippable('OTHER')).toBe(false);
  });

  describe('fitsBackpack', () => {
    const times = (scope: ItemScope, count: number): ItemScope[] =>
      Array.from({ length: count }, () => scope);

    it('takes nine units at most, three per row', () => {
      expect(fitsBackpack([])).toBe(true);
      expect(
        fitsBackpack([
          ...times('PRACTICAL_ONLY', 3),
          ...times('THEORETICAL_ONLY', 3),
          ...times('NO_EXAMS', 3),
        ]),
      ).toBe(true);
      expect(fitsBackpack(times('ALL', 9))).toBe(true);
      expect(fitsBackpack(times('ALL', 10))).toBe(false);
    });

    it('refuses a fourth unit of a scope with a row of its own', () => {
      expect(fitsBackpack(times('PRACTICAL_ONLY', 4))).toBe(false);
    });

    it('lets general units take the room the other scopes leave', () => {
      expect(fitsBackpack([...times('PRACTICAL_ONLY', 3), ...times('ALL', 6)])).toBe(true);
      expect(fitsBackpack([...times('PRACTICAL_ONLY', 3), ...times('ALL', 7)])).toBe(false);
    });

    it('counts a unit that is already in the backpack against the nine', () => {
      const equipped = [...times('THEORETICAL_ONLY', 3), ...times('ALL', 5)];

      expect(fitsBackpack(equipped)).toBe(true);
      expect(fitsBackpack([...equipped, 'NO_EXAMS'])).toBe(true);
      expect(fitsBackpack([...equipped, 'NO_EXAMS', 'ALL'])).toBe(false);
    });

    it('fits no unit of a scope that has no row', () => {
      expect(fitsBackpack(['OTHER'])).toBe(false);
    });
  });

  it('gives every unit of an item its own slot', () => {
    const layout = buildLayout([item('p', 'PRACTICAL_ONLY', ['p1', 'p2'])]);

    expect(layout.PRACTICAL_ONLY).toEqual(['p1', 'p2', null]);
    expect(layoutSelection(layout)).toEqual(['p1', 'p2']);
  });

  it('puts general items where the student left them, or in the first free row', () => {
    const general = item('g', 'ALL', ['g1', 'g2']);

    expect(buildLayout([general], { g2: 'NO_EXAMS' }).NO_EXAMS).toEqual(['g2', null, null]);
    expect(buildLayout([general]).PRACTICAL_ONLY).toEqual(['g1', 'g2', null]);
  });

  it('keeps units that do not fit after the last slot instead of hiding them', () => {
    const layout = buildLayout([item('p', 'PRACTICAL_ONLY', ['a', 'b', 'c', 'd'])]);

    expect(layout.PRACTICAL_ONLY).toEqual(['a', 'b', 'c', 'd']);
  });

  it('places a unit only in a free slot of a row it fits', () => {
    const layout = buildLayout([item('p', 'PRACTICAL_ONLY', ['p1'])]);

    expect(placeUnit(layout, 't1', 'THEORETICAL_ONLY', { row: 'PRACTICAL_ONLY', index: 1 })).toBe(
      null,
    );
    expect(placeUnit(layout, 'g1', 'ALL', { row: 'PRACTICAL_ONLY', index: 0 })).toBe(null);
    expect(
      placeUnit(layout, 'g1', 'ALL', { row: 'PRACTICAL_ONLY', index: 1 })?.PRACTICAL_ONLY,
    ).toEqual(['p1', 'g1', null]);
  });

  it('moves a unit that was already in another slot', () => {
    const layout = buildLayout([item('g', 'ALL', ['g1'])]);
    const moved = placeUnit(layout, 'g1', 'ALL', { row: 'NO_EXAMS', index: 2 })!;

    expect(slotOf(moved, 'g1')).toEqual({ row: 'NO_EXAMS', index: 2 });
    expect(moved.PRACTICAL_ONLY).toEqual([null, null, null]);
    expect(layoutPreferences(moved)).toEqual({ g1: 'NO_EXAMS' });
  });

  it('frees the slot of a removed unit', () => {
    const layout = removeUnit(buildLayout([item('p', 'PRACTICAL_ONLY', ['p1', 'p2'])]), 'p1');

    expect(layout.PRACTICAL_ONLY).toEqual([null, 'p2', null]);
    expect(firstFreeSlot(layout, 'PRACTICAL_ONLY')).toEqual({ row: 'PRACTICAL_ONLY', index: 0 });
  });

  it('finds no free slot for a scope that has no row, or a full row', () => {
    const full = buildLayout([item('p', 'PRACTICAL_ONLY', ['a', 'b', 'c'])]);

    expect(firstFreeSlot(full, 'PRACTICAL_ONLY')).toBe(null);
    expect(firstFreeSlot(full, 'ALL')).toEqual({ row: 'THEORETICAL_ONLY', index: 0 });
    expect(firstFreeSlot(full, 'OTHER')).toBe(null);
  });

  it('makes up stable unit ids for items without instance ids', () => {
    expect(unitIds({ ...item('x', 'ALL', []), instanceIds: undefined, quantity: 2 })).toEqual([
      'x#0',
      'x#1',
    ]);
  });
});
