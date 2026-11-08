import type { AccountingItem, ItemScope } from './accounting.models';
import {
  BAG_ROWS,
  backpackItems,
  buildLayout,
  canEquipIn,
  firstFreeSlot,
  fitsBackpack,
  freeSlotFrom,
  isEquippable,
  isOverflowing,
  layoutIds,
  layoutSelection,
  placeUnit,
  removeUnit,
  scopeOfRow,
  selectionWithRows,
  slotOf,
  unitIds,
  type BagRow,
} from './equip-layout';

/** An item whose units are equipped in `rows`, in order; a unit without a row is not equipped. */
const item = (
  id: string,
  scope: ItemScope,
  instanceIds: string[],
  rows: readonly (BagRow | null)[] = [],
): AccountingItem => {
  const instanceRows: Record<string, BagRow> = {};
  instanceIds.forEach((unit, index) => {
    const row = rows[index];
    if (row) instanceRows[unit] = row;
  });
  return {
    id,
    name: id,
    art: { kind: 'chest', tier: 1 },
    scope,
    quantity: instanceIds.length,
    instanceIds,
    instanceRows,
  };
};

const rowsFor = (count: number, row: BagRow): BagRow[] => Array.from({ length: count }, () => row);

describe('equip layout', () => {
  it('finds the next free slot of a row from a chosen one, wrapping to its start', () => {
    const layout = buildLayout([
      item('p', 'PRACTICAL_ONLY', ['p1', 'p2'], rowsFor(2, 'PRACTICAL')),
    ]);
    const full = buildLayout([
      item('p', 'PRACTICAL_ONLY', ['p1', 'p2', 'p3'], rowsFor(3, 'PRACTICAL')),
    ]);

    expect(freeSlotFrom(layout, { row: 'PRACTICAL', index: 0 })).toEqual({
      row: 'PRACTICAL',
      index: 2,
    });
    expect(freeSlotFrom(layout, { row: 'THEORETICAL', index: 1 })).toEqual({
      row: 'THEORETICAL',
      index: 1,
    });
    expect(freeSlotFrom(full, { row: 'PRACTICAL', index: 1 })).toBe(null);
  });

  describe('rows of each scope (Accounting EquipmentRow.admits)', () => {
    const admitted: [ItemScope, BagRow[]][] = [
      ['ALL', ['PRACTICAL', 'THEORETICAL']],
      ['PRACTICAL_ONLY', ['PRACTICAL']],
      ['THEORETICAL_ONLY', ['THEORETICAL']],
      ['NO_EXAMS', ['EXERCISES_ONLY']],
    ];

    for (const [scope, rows] of admitted) {
      it(`a ${scope} item goes only in ${rows.join(' or ') || 'no row'}`, () => {
        expect(BAG_ROWS.filter(row => canEquipIn(scope, row))).toEqual(rows);
        expect(isEquippable(scope)).toBe(rows.length > 0);
      });
    }

    it('never lets a general item into the third row', () => {
      expect(canEquipIn('ALL', 'EXERCISES_ONLY')).toBe(false);
    });

    it('names each row after the scope of its section', () => {
      expect(BAG_ROWS.map(scopeOfRow)).toEqual(['PRACTICAL_ONLY', 'THEORETICAL_ONLY', 'NO_EXAMS']);
    });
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
    });

    it('fits six general units at most: they never take the third row', () => {
      expect(fitsBackpack(times('ALL', 6))).toBe(true);
      expect(fitsBackpack(times('ALL', 7))).toBe(false);
      expect(fitsBackpack([...times('ALL', 6), ...times('NO_EXAMS', 3)])).toBe(true);
    });

    it('lets the third row take only units of any challenge that is not an exam', () => {
      expect(fitsBackpack(times('NO_EXAMS', 3))).toBe(true);
      expect(fitsBackpack(times('NO_EXAMS', 4))).toBe(false);
    });

    it('refuses a fourth unit of a scope with a single row', () => {
      expect(fitsBackpack(times('PRACTICAL_ONLY', 4))).toBe(false);
    });

    it('lets general units take the room Prácticos and Teóricos leave', () => {
      expect(fitsBackpack([...times('PRACTICAL_ONLY', 3), ...times('ALL', 3)])).toBe(true);
      expect(fitsBackpack([...times('PRACTICAL_ONLY', 3), ...times('ALL', 4)])).toBe(false);
    });

    it('counts a unit that is already in the backpack against the nine', () => {
      const equipped = [...times('THEORETICAL_ONLY', 3), ...times('ALL', 2)];

      expect(fitsBackpack([...equipped, 'ALL'])).toBe(true);
      expect(fitsBackpack([...equipped, 'ALL', 'ALL'])).toBe(false);
      expect(fitsBackpack([...equipped, 'ALL', 'NO_EXAMS'])).toBe(true);
    });
  });

  describe('buildLayout', () => {
    it('keeps a unit in use in its slot and sends it back in the selection', () => {
      const layout = buildLayout(
        backpackItems({
          equippedItems: [item('g', 'ALL', ['g1'], ['PRACTICAL'])],
          reservedItems: [item('r', 'ALL', ['r1'], ['PRACTICAL'])],
        }),
      );

      expect(layout.PRACTICAL).toEqual(['g1', 'r1', null]);
      expect(layoutSelection(layout)).toEqual([
        { itemInstanceId: 'g1', row: 'PRACTICAL' },
        { itemInstanceId: 'r1', row: 'PRACTICAL' },
      ]);
    });

    it('keeps every unit in the slot it had when a challenge starts or ends', () => {
      const before = buildLayout([
        item('p', 'PRACTICAL_ONLY', ['a', 'b', 'c'], rowsFor(3, 'PRACTICAL')),
      ]);

      // "b" goes into a challenge: Accounting now lists it apart, after the equipped ones.
      const during = buildLayout(
        backpackItems({
          equippedItems: [item('p', 'PRACTICAL_ONLY', ['a', 'c'], rowsFor(2, 'PRACTICAL'))],
          reservedItems: [item('p', 'PRACTICAL_ONLY', ['b'], ['PRACTICAL'])],
        }),
        before,
      );
      const after = buildLayout(
        [item('p', 'PRACTICAL_ONLY', ['a', 'c', 'b'], rowsFor(3, 'PRACTICAL'))],
        during,
      );

      expect(during.PRACTICAL).toEqual(['a', 'b', 'c']);
      expect(after.PRACTICAL).toEqual(['a', 'b', 'c']);
    });

    it('never pushes an equipped unit out for one in use: the extra one goes past the last slot', () => {
      const before = buildLayout([
        item('p', 'PRACTICAL_ONLY', ['a', 'b', 'c'], rowsFor(3, 'PRACTICAL')),
      ]);
      const layout = buildLayout(
        backpackItems({
          equippedItems: [item('p', 'PRACTICAL_ONLY', ['a', 'b', 'c'], rowsFor(3, 'PRACTICAL'))],
          reservedItems: [item('d', 'PRACTICAL_ONLY', ['d1'], ['PRACTICAL'])],
        }),
        before,
      );

      expect(layout.PRACTICAL).toEqual(['a', 'b', 'c', 'd1']);
      expect(isOverflowing(layout)).toBe(true);
    });

    it('says when a row holds more units than its slots, and keeps them all', () => {
      const ids = ['a', 'b', 'c', 'd'];
      const layout = buildLayout([item('p', 'PRACTICAL_ONLY', ids, rowsFor(4, 'PRACTICAL'))]);

      expect(isOverflowing(layout)).toBe(true);
      expect(layoutIds(layout)).toEqual(ids);
      expect(isOverflowing(buildLayout([]))).toBe(false);
    });

    it('puts every equipped unit in the row Accounting keeps for it', () => {
      const general = item('g', 'ALL', ['g1', 'g2'], ['THEORETICAL', 'PRACTICAL']);
      const layout = buildLayout([general, item('n', 'NO_EXAMS', ['n1'], ['EXERCISES_ONLY'])]);

      expect(layout).toEqual({
        PRACTICAL: ['g2', null, null],
        THEORETICAL: ['g1', null, null],
        EXERCISES_ONLY: ['n1', null, null],
      });
      expect(layoutSelection(layout)).toEqual([
        { itemInstanceId: 'g2', row: 'PRACTICAL' },
        { itemInstanceId: 'g1', row: 'THEORETICAL' },
        { itemInstanceId: 'n1', row: 'EXERCISES_ONLY' },
      ]);
      expect(layoutIds(layout)).toEqual(['g2', 'g1', 'n1']);
    });

    it('does not place a unit that came without a row', () => {
      const layout = buildLayout([item('g', 'ALL', ['g1', 'g2'], ['PRACTICAL', null])]);

      expect(layoutIds(layout)).toEqual(['g1']);
      expect(slotOf(layout, 'g2')).toBe(null);
    });

    it('keeps units beyond the slots of their row after the last one instead of hiding them', () => {
      const layout = buildLayout([
        item('p', 'PRACTICAL_ONLY', ['a', 'b', 'c', 'd'], rowsFor(4, 'PRACTICAL')),
      ]);

      expect(layout.PRACTICAL).toEqual(['a', 'b', 'c', 'd']);
    });
  });

  it('places a unit only in a free slot of a row it fits', () => {
    const layout = buildLayout([item('p', 'PRACTICAL_ONLY', ['p1'], ['PRACTICAL'])]);

    expect(placeUnit(layout, 't1', 'THEORETICAL_ONLY', { row: 'PRACTICAL', index: 1 })).toBe(null);
    expect(placeUnit(layout, 'g1', 'ALL', { row: 'PRACTICAL', index: 0 })).toBe(null);
    expect(placeUnit(layout, 'g1', 'ALL', { row: 'EXERCISES_ONLY', index: 0 })).toBe(null);
    expect(placeUnit(layout, 'g1', 'ALL', { row: 'PRACTICAL', index: 1 })?.PRACTICAL).toEqual([
      'p1',
      'g1',
      null,
    ]);
  });

  it('moves a unit that was already in another slot, and sends its new row', () => {
    const layout = buildLayout([item('g', 'ALL', ['g1'], ['PRACTICAL'])]);
    const moved = placeUnit(layout, 'g1', 'ALL', { row: 'THEORETICAL', index: 2 })!;

    expect(slotOf(moved, 'g1')).toEqual({ row: 'THEORETICAL', index: 2 });
    expect(moved.PRACTICAL).toEqual([null, null, null]);
    expect(layoutSelection(moved)).toEqual([{ itemInstanceId: 'g1', row: 'THEORETICAL' }]);
  });

  it('frees the slot of a removed unit', () => {
    const layout = removeUnit(
      buildLayout([item('p', 'PRACTICAL_ONLY', ['p1', 'p2'], rowsFor(2, 'PRACTICAL'))]),
      'p1',
    );

    expect(layout.PRACTICAL).toEqual([null, 'p2', null]);
    expect(firstFreeSlot(layout, 'PRACTICAL_ONLY')).toEqual({ row: 'PRACTICAL', index: 0 });
  });

  it('finds no free slot in a full row, and never sends a general item to the third row', () => {
    const full = buildLayout([
      item('p', 'PRACTICAL_ONLY', ['a', 'b', 'c'], rowsFor(3, 'PRACTICAL')),
      item('t', 'THEORETICAL_ONLY', ['d', 'e', 'f'], rowsFor(3, 'THEORETICAL')),
    ]);

    expect(firstFreeSlot(full, 'PRACTICAL_ONLY')).toBe(null);
    expect(firstFreeSlot(full, 'ALL')).toBe(null);
    expect(firstFreeSlot(full, 'NO_EXAMS')).toEqual({ row: 'EXERCISES_ONLY', index: 0 });
  });

  it('leaves out a unit whose row the screen does not know instead of breaking', () => {
    const odd = item('a', 'ALL', ['a1', 'a2'], ['PRACTICAL']);
    const withUnknown = {
      ...odd,
      instanceRows: { ...odd.instanceRows, a2: 'ACCESSORY' as BagRow },
    };

    expect(layoutIds(buildLayout([withUnknown]))).toEqual(['a1']);
  });

  describe('selectionWithRows', () => {
    it('keeps the row a unit already has and puts a new general one in Prácticos first', () => {
      expect(
        selectionWithRows([
          { instanceId: 'g1', scope: 'ALL', row: 'THEORETICAL' },
          { instanceId: 'g2', scope: 'ALL' },
          { instanceId: 'n1', scope: 'NO_EXAMS' },
        ]),
      ).toEqual([
        { itemInstanceId: 'g1', row: 'THEORETICAL' },
        { itemInstanceId: 'g2', row: 'PRACTICAL' },
        { itemInstanceId: 'n1', row: 'EXERCISES_ONLY' },
      ]);
    });

    it('never moves a unit that keeps its row, even beyond the slots, so taking out always goes through', () => {
      const four = ['a', 'b', 'c', 'd'].map(instanceId => ({
        instanceId,
        scope: 'PRACTICAL_ONLY' as const,
        row: 'PRACTICAL' as const,
      }));

      expect(selectionWithRows(four)?.map(item => item.row)).toEqual(rowsFor(4, 'PRACTICAL'));
    });

    it('moves a unit whose row no longer admits it', () => {
      expect(
        selectionWithRows([{ instanceId: 'g1', scope: 'ALL', row: 'EXERCISES_ONLY' }]),
      ).toEqual([{ itemInstanceId: 'g1', row: 'PRACTICAL' }]);
    });

    it('sends general units to Teóricos once Prácticos is full', () => {
      const units = ['a', 'b', 'c', 'd'].map(instanceId => ({ instanceId, scope: 'ALL' as const }));

      expect(selectionWithRows(units)?.map(item => item.row)).toEqual([
        'PRACTICAL',
        'PRACTICAL',
        'PRACTICAL',
        'THEORETICAL',
      ]);
    });

    it('places scoped units before general ones, so whatever fitsBackpack accepts also gets rows', () => {
      const units = [
        { instanceId: 'g1', scope: 'ALL' as const },
        ...['p1', 'p2', 'p3'].map(instanceId => ({
          instanceId,
          scope: 'PRACTICAL_ONLY' as const,
        })),
      ];

      expect(fitsBackpack(units.map(unit => unit.scope))).toBe(true);
      expect(selectionWithRows(units)).toEqual([
        { itemInstanceId: 'g1', row: 'THEORETICAL' },
        { itemInstanceId: 'p1', row: 'PRACTICAL' },
        { itemInstanceId: 'p2', row: 'PRACTICAL' },
        { itemInstanceId: 'p3', row: 'PRACTICAL' },
      ]);
    });

    it('answers null when the units do not fit the backpack', () => {
      const units = Array.from({ length: 7 }, (_, i) => ({
        instanceId: `g${i}`,
        scope: 'ALL' as const,
      }));

      expect(selectionWithRows(units)).toBe(null);
    });
  });

  it('makes up stable unit ids for items without instance ids', () => {
    expect(unitIds({ ...item('x', 'ALL', []), instanceIds: undefined, quantity: 2 })).toEqual([
      'x#0',
      'x#1',
    ]);
  });
});
