import { describe, expect, it } from 'vitest';

import {
  canMoveTo,
  canPickMore,
  chooseRow,
  differsFrom,
  dropUnit,
  equippableStacks,
  equippedIds,
  equippedStrays,
  fitsFilter,
  isBackpackFull,
  movesSomething,
  onTopOfEquipped,
  pickedUnits,
  pressRemoves,
  pressStack,
  sameSelection,
  sharedRow,
  teamRows,
  withEquipped,
} from './inventory-equipment';
import type { InventoryItemView } from './inventory.models';
import type { BackendEquipSummaryItem } from '../../../accounting/data-access/accounting-http/backend-accounting.dto';

/** A unit as Accounting reports it now: the same fields of the Roadmap read, typed for Accounting. */
function fresh(
  id: string,
  status: BackendEquipSummaryItem['status'],
  over: Partial<BackendEquipSummaryItem> = {},
): BackendEquipSummaryItem {
  return {
    itemInstanceId: id,
    catalogItemId: `catalog-${id}`,
    itemName: id,
    itemType: 'SHIELD',
    itemEffect: 'ABSORB_FAILURE',
    applicableChallengeScope: 'ALL',
    status,
    maxCharges: 1,
    remainingUses: 1,
    // Accounting keeps a row for every EQUIPPED unit; a general one is in Prácticos by default.
    ...(status === 'EQUIPPED' ? { equippedRow: 'PRACTICAL' as const } : {}),
    ...over,
  };
}

function unit(id: string, over: Partial<InventoryItemView> = {}): InventoryItemView {
  return {
    itemInstanceId: id,
    catalogItemId: 'shield',
    itemName: 'Escudo',
    itemType: 'SHIELD',
    itemEffect: 'ABSORB_FAILURE',
    applicableChallengeScope: 'ALL',
    status: 'AVAILABLE',
    maxCharges: 1,
    remainingUses: 1,
    ...over,
  };
}

/** `count` units of one catalog item, with ids `<catalog>-1`, `<catalog>-2`... */
function units(
  catalog: string,
  count: number,
  over: Partial<InventoryItemView> = {},
): InventoryItemView[] {
  return Array.from({ length: count }, (_, i) =>
    unit(`${catalog}-${i + 1}`, { catalogItemId: catalog, itemName: catalog, ...over }),
  );
}

const ids = (...list: string[]): ReadonlySet<string> => new Set(list);

describe('inventory equipment', () => {
  describe('equippableStacks', () => {
    it('groups the units of one catalog item with the same charges left', () => {
      const stacks = equippableStacks([
        ...units('xp', 3, { itemType: 'BOOST_XP' }),
        unit('xp-low', { catalogItemId: 'xp', itemType: 'BOOST_XP', remainingUses: 0 }),
      ]);

      expect(stacks).toHaveLength(2);
      expect(stacks[0]).toMatchObject({ quantity: 3, instanceIds: ['xp-1', 'xp-2', 'xp-3'] });
    });

    it('leaves out the units in an attempt, the spent ones and the ones of an unknown state', () => {
      const stacks = equippableStacks([
        unit('a'),
        unit('b', { catalogItemId: 'b', status: 'RESERVED' }),
        unit('c', { catalogItemId: 'c', status: 'CONSUMED' }),
        unit('d', { catalogItemId: 'd', status: 'LEGACY_UNKNOWN' }),
        unit('e', { catalogItemId: 'e', status: 'EQUIPPED' }),
      ]);

      expect(stacks.flatMap(stack => stack.instanceIds ?? [])).toEqual(['a', 'e']);
    });

    it('leaves out the items whose scope has no row in the backpack', () => {
      const stacks = equippableStacks([
        unit('a'),
        unit('b', { catalogItemId: 'b', applicableChallengeScope: 'SOMETHING_NEW' }),
        unit('c', { catalogItemId: 'c', applicableChallengeScope: 'NO_EXAMS' }),
      ]);

      expect(stacks.map(stack => stack.scope)).toEqual(['ALL', 'NO_EXAMS']);
    });
  });

  describe('equippedStrays', () => {
    it('lists no stray: a unit of a scope the backpack does not know is left out, as Accounting does', () => {
      const strays = equippedStrays([
        unit('ok', { status: 'EQUIPPED' }),
        unit('odd', { catalogItemId: 'odd', status: 'EQUIPPED', applicableChallengeScope: 'NEW' }),
        unit('odd-free', {
          catalogItemId: 'odd2',
          status: 'AVAILABLE',
          applicableChallengeScope: 'NEW',
        }),
      ]);

      expect(strays).toEqual([]);
    });
  });

  describe('onTopOfEquipped', () => {
    it('keeps what was equipped from another place while the screen was open', () => {
      const result = onTopOfEquipped(
        [fresh('a', 'EQUIPPED'), fresh('elsewhere', 'EQUIPPED'), fresh('b', 'AVAILABLE')],
        ids('a'),
        ids('a', 'b'),
      );

      expect(result.items.map(item => item.itemInstanceId).sort()).toEqual(['a', 'b', 'elsewhere']);
      expect(result.fits).toBe(true);
    });

    it('applies only what the student took out, not the whole old read', () => {
      const result = onTopOfEquipped(
        [fresh('a', 'EQUIPPED'), fresh('c', 'EQUIPPED'), fresh('elsewhere', 'EQUIPPED')],
        ids('a', 'c'),
        ids('a'),
      );

      expect(result.items.map(item => item.itemInstanceId).sort()).toEqual(['a', 'elsewhere']);
    });

    it('asks for what the student added even when Accounting does not list it as equipped', () => {
      const result = onTopOfEquipped([fresh('b', 'AVAILABLE')], ids(), ids('b'));

      expect(result.items).toEqual([{ itemInstanceId: 'b', row: 'PRACTICAL' }]);
    });

    it('does not send an added unit Accounting no longer lists as pickable, and counts it', () => {
      const result = onTopOfEquipped(
        [
          fresh('a', 'EQUIPPED'),
          fresh('reserved', 'RESERVED'),
          fresh('consumed', 'CONSUMED'),
          fresh('b', 'AVAILABLE'),
        ],
        ids('a'),
        ids('a', 'b', 'reserved', 'consumed', 'unknown'),
      );

      expect(result.items.map(item => item.itemInstanceId).sort()).toEqual(['a', 'b']);
      expect(result.gone).toBe(3);
      expect(result.fits).toBe(true);
    });

    it('reports no unit gone when everything added is still pickable', () => {
      const result = onTopOfEquipped([fresh('b', 'AVAILABLE')], ids(), ids('b'));

      expect(result.gone).toBe(0);
    });

    it('does not fit when what was equipped elsewhere leaves no room for what was added', () => {
      const practical = Array.from({ length: 3 }, (_, i) => fresh(`p${i}`, 'EQUIPPED'));
      const theoretical = Array.from({ length: 3 }, (_, i) =>
        fresh(`t${i}`, 'EQUIPPED', { equippedRow: 'THEORETICAL' }),
      );
      const result = onTopOfEquipped(
        [...practical, ...theoretical, fresh('b', 'AVAILABLE')],
        ids(),
        ids('b'),
      );

      expect(result.items).toEqual([]);
      expect(result.fits).toBe(false);
    });

    it('puts an added general unit in Teóricos when Prácticos is full, never in the third row', () => {
      const practical = Array.from({ length: 3 }, (_, i) => fresh(`p${i}`, 'EQUIPPED'));
      const result = onTopOfEquipped([...practical, fresh('b', 'AVAILABLE')], ids(), ids('b'));

      expect(result.items.find(item => item.itemInstanceId === 'b')).toEqual({
        itemInstanceId: 'b',
        row: 'THEORETICAL',
      });
    });

    it('keeps the row of what was already equipped when it saves', () => {
      const result = onTopOfEquipped(
        [fresh('t', 'EQUIPPED', { equippedRow: 'THEORETICAL' }), fresh('b', 'AVAILABLE')],
        ids('t'),
        ids('t', 'b'),
      );

      expect(result.items).toEqual([
        { itemInstanceId: 't', row: 'THEORETICAL' },
        { itemInstanceId: 'b', row: 'PRACTICAL' },
      ]);
    });

    it('always fits a save that only takes units out, even over nine', () => {
      const ten = Array.from({ length: 10 }, (_, i) => fresh(`e${i}`, 'EQUIPPED'));
      const result = onTopOfEquipped(ten, ids('e0'), ids());

      expect(result.items).toHaveLength(9);
      expect(result.fits).toBe(true);
    });

    it('does not count against the nine a unit whose scope has no row', () => {
      const eight = Array.from({ length: 8 }, (_, i) => fresh(`e${i}`, 'EQUIPPED'));
      // A scope the front does not know: Accounting types it as a closed set, the wire does not.
      const odd = fresh('odd', 'EQUIPPED', {
        applicableChallengeScope:
          'SOMETHING_NEW' as BackendEquipSummaryItem['applicableChallengeScope'],
      });
      const result = onTopOfEquipped([...eight, odd, fresh('b', 'AVAILABLE')], ids(), ids('b'));

      expect(result.items).toHaveLength(10);
      expect(result.fits).toBe(true);
    });
  });

  it('compares two selections by content, not by order or identity', () => {
    expect(sameSelection(ids('a', 'b'), ids('b', 'a'))).toBe(true);
    expect(sameSelection(ids('a'), ids('a', 'b'))).toBe(false);
  });

  it('knows which instances are equipped now', () => {
    expect(
      equippedIds([
        unit('a', { status: 'EQUIPPED' }),
        unit('b'),
        unit('c', { status: 'RESERVED' }),
      ]),
    ).toEqual(ids('a'));
  });

  it('shows a general item for every type of challenge and the rest only for their own', () => {
    const [general, practical] = equippableStacks([
      unit('g'),
      unit('p', { catalogItemId: 'p', applicableChallengeScope: 'PRACTICAL_ONLY' }),
    ]);

    expect(fitsFilter(general, 'ANY')).toBe(true);
    expect(fitsFilter(general, 'THEORETICAL_ONLY')).toBe(true);
    expect(fitsFilter(practical, 'ANY')).toBe(true);
    expect(fitsFilter(practical, 'PRACTICAL_ONLY')).toBe(true);
    expect(fitsFilter(practical, 'THEORETICAL_ONLY')).toBe(false);
  });

  describe('pressStack', () => {
    it('picks a single unit and takes it out on the next press', () => {
      const stacks = equippableStacks([unit('a')]);

      const picked = pressStack(stacks[0], ids(), stacks);
      expect(picked).toEqual({ selection: ids('a'), blocked: false });
      expect(pressStack(stacks[0], picked.selection, stacks)).toEqual({
        selection: ids(),
        blocked: false,
      });
    });

    it('picks one more unit per press and goes back to none after the last', () => {
      const stacks = equippableStacks(units('xp', 3));
      let selection: ReadonlySet<string> = ids();
      const seen: number[] = [];

      for (let press = 0; press < 4; press++) {
        selection = pressStack(stacks[0], selection, stacks).selection;
        seen.push(pickedUnits(stacks[0], selection));
      }

      expect(seen).toEqual([1, 2, 3, 0]);
    });

    it('does not pick a tenth unit, says so and leaves the selection as it was', () => {
      const stacks = equippableStacks([...units('a', 9), unit('b', { catalogItemId: 'b' })]);
      const selection = ids(...units('a', 9).map(u => u.itemInstanceId));

      const result = pressStack(stacks[1], selection, stacks);

      expect(result).toEqual({ selection, blocked: true });
      expect(isBackpackFull(selection, stacks)).toBe(true);
    });

    it('counts the picked units of every type of challenge, also those not shown', () => {
      const stacks = equippableStacks([
        ...units('practical', 3, { applicableChallengeScope: 'PRACTICAL_ONLY' }),
        ...units('practical-extra', 1, { applicableChallengeScope: 'PRACTICAL_ONLY' }),
      ]);
      const selection = ids('practical-1', 'practical-2', 'practical-3');

      expect(pressStack(stacks[1], selection, stacks).blocked).toBe(true);
    });

    it('lets a general item fill the rows the other scopes leave free', () => {
      const stacks = equippableStacks([
        ...units('practical', 3, { applicableChallengeScope: 'PRACTICAL_ONLY' }),
        ...units('general', 6),
        ...units('one-more', 1),
      ]);
      const selection = ids(...(stacks[0].instanceIds ?? []), ...(stacks[1].instanceIds ?? []));

      expect(selection.size).toBe(9);
      expect(pressStack(stacks[2], selection, stacks).blocked).toBe(true);
    });

    it('takes the units of an item out when the backpack is full and the item has some picked', () => {
      const stacks = equippableStacks([...units('a', 8), ...units('b', 2)]);
      const selection = ids(...(stacks[0].instanceIds ?? []), 'b-1');

      expect(canPickMore(stacks[1], selection, stacks)).toBe(false);
      const result = pressStack(stacks[1], selection, stacks);

      expect(result.blocked).toBe(false);
      expect(result.selection.has('b-1')).toBe(false);
      expect(result.selection.size).toBe(8);
    });

    it('keeps an equipped unit that is not in the list instead of dropping it from the save', () => {
      const stacks = equippableStacks([unit('a')]);
      const selection = ids('ghost');

      const result = pressStack(stacks[0], selection, stacks);

      expect(result.selection).toEqual(ids('ghost', 'a'));
    });
  });

  describe('pressRemoves', () => {
    it('is false while one more unit can be picked', () => {
      const stacks = equippableStacks(units('xp', 3));

      expect(pressRemoves(stacks[0], ids('xp-1'), stacks)).toBe(false);
    });

    it('is true when every unit the student owns of the item is picked', () => {
      const stacks = equippableStacks(units('xp', 2));

      expect(pressRemoves(stacks[0], ids('xp-1', 'xp-2'), stacks)).toBe(true);
    });

    it('is true when units are left but the backpack has no room for them', () => {
      const stacks = equippableStacks([...units('a', 8), ...units('b', 2)]);
      const picked = ids(...(stacks[0].instanceIds ?? []), 'b-1');

      expect(pressRemoves(stacks[1], picked, stacks)).toBe(true);
    });

    it('is false for an item with nothing picked, even when the backpack is full', () => {
      const stacks = equippableStacks([...units('a', 9), ...units('b', 1)]);

      expect(pressRemoves(stacks[1], ids(...(stacks[0].instanceIds ?? [])), stacks)).toBe(false);
    });
  });

  describe('isBackpackFull', () => {
    it('is not full while something still fits', () => {
      const stacks = equippableStacks(units('xp', 3));

      expect(isBackpackFull(ids('xp-1'), stacks)).toBe(false);
    });

    it('is not full just because everything the student owns is picked', () => {
      const stacks = equippableStacks(units('xp', 3));

      expect(isBackpackFull(ids('xp-1', 'xp-2', 'xp-3'), stacks)).toBe(false);
    });

    it('is full when units are left and none of them fits', () => {
      const stacks = equippableStacks([...units('a', 9), ...units('b', 1)]);

      expect(isBackpackFull(ids(...(stacks[0].instanceIds ?? [])), stacks)).toBe(true);
    });
  });

  it('takes out one unit of an item, the last one picked', () => {
    const stacks = equippableStacks(units('xp', 3));

    expect(dropUnit(stacks[0], ids('xp-1', 'xp-2'))).toEqual(ids('xp-1'));
    expect(dropUnit(stacks[0], ids())).toEqual(ids());
  });

  it('tells a selection that changed from the one that is equipped', () => {
    expect(differsFrom(ids('a', 'b'), ids('b', 'a'))).toBe(false);
    expect(differsFrom(ids('a'), ids('a', 'b'))).toBe(true);
    expect(differsFrom(ids('a', 'c'), ids('a', 'b'))).toBe(true);
  });

  describe('withEquipped', () => {
    it('marks as equipped what Accounting says and frees the rest of the equipped', () => {
      const items = [
        unit('a'),
        unit('b', { status: 'EQUIPPED' }),
        unit('c', { status: 'EQUIPPED' }),
      ];

      expect(
        withEquipped(items, [
          { itemInstanceId: 'a', row: 'PRACTICAL' },
          { itemInstanceId: 'b', row: 'THEORETICAL' },
        ]).map(item => item.status),
      ).toEqual(['EQUIPPED', 'EQUIPPED', 'AVAILABLE']);
    });

    it('does not touch a unit in an attempt or a spent one', () => {
      const items = [unit('r', { status: 'RESERVED' }), unit('s', { status: 'CONSUMED' })];

      expect(
        withEquipped(items, [
          { itemInstanceId: 'r', row: 'PRACTICAL' },
          { itemInstanceId: 's', row: 'PRACTICAL' },
        ]),
      ).toEqual(items);
    });
  });
});

describe('rows chosen on the Roadmap screen', () => {
  const general = equippableStacks(units('g', 2));
  const practical = equippableStacks(units('p', 3, { applicableChallengeScope: 'PRACTICAL_ONLY' }));
  const stacks = [...general, ...practical];

  it('moves a general unit to the row the student chose when saving', () => {
    const result = onTopOfEquipped(
      [fresh('a', 'EQUIPPED'), fresh('b', 'AVAILABLE')],
      ids('a'),
      ids('a', 'b'),
      new Map([
        ['a', 'THEORETICAL'],
        ['b', 'THEORETICAL'],
      ]),
    );

    expect(result.items).toEqual([
      { itemInstanceId: 'a', row: 'THEORETICAL' },
      { itemInstanceId: 'b', row: 'THEORETICAL' },
    ]);
  });

  it('keeps the row Accounting has when the student did not choose another one', () => {
    const result = onTopOfEquipped(
      [fresh('a', 'EQUIPPED', { equippedRow: 'THEORETICAL' })],
      ids('a'),
      ids('a'),
      new Map(),
    );

    expect(result.items).toEqual([{ itemInstanceId: 'a', row: 'THEORETICAL' }]);
  });

  it('shows the row each picked unit would be saved in, with the choices applied', () => {
    const selection = ids('g-1', 'g-2');
    const placement = teamRows(stacks, selection, new Map(), new Map([['g-2', 'THEORETICAL']]));

    expect(placement?.get('g-1')).toBe('PRACTICAL');
    expect(placement?.get('g-2')).toBe('THEORETICAL');
    expect(sharedRow(general[0], selection, placement ?? new Map())).toBe(null);
  });

  it('does not let an item move to a row without room for all its units', () => {
    const selection = ids('g-1', 'g-2', 'p-1', 'p-2', 'p-3');
    const placement = teamRows(stacks, selection, new Map(), new Map()) ?? new Map();

    expect(sharedRow(general[0], selection, placement)).toBe('THEORETICAL');
    expect(canMoveTo(general[0], selection, placement, 'PRACTICAL')).toBe(false);
    expect(canMoveTo(general[0], selection, placement, 'EXERCISES_ONLY')).toBe(false);
    expect(canMoveTo(general[0], selection, placement, 'THEORETICAL')).toBe(true);
  });

  it('records a choice for every picked unit of the item and tells a real move apart', () => {
    const selection = ids('g-1');
    const rows = new Map([['g-1', 'PRACTICAL' as const]]);
    const choices = chooseRow(general[0], selection, new Map(), 'THEORETICAL');

    expect([...choices]).toEqual([['g-1', 'THEORETICAL']]);
    expect(movesSomething(selection, rows, choices)).toBe(true);
    expect(
      movesSomething(selection, rows, chooseRow(general[0], selection, new Map(), 'PRACTICAL')),
    ).toBe(false);
  });
});
