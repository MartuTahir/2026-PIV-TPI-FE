import type { AccountingItem, ItemScope } from './accounting.models';
import type { BagLayout, BagRow } from './equip-layout';
import { spareUnits, unitsForChallenge, type OwnedUnit } from './item-use';

/** One unit of an item, bought at `bought` with `usesLeft` uses. */
function unit(
  id: string,
  effect: string | undefined,
  scope: ItemScope,
  bought: string,
  usesLeft = 1,
): [string, AccountingItem] {
  return [
    id,
    {
      id: `item-${id}`,
      name: id,
      art: { kind: 'shield', tier: 1 },
      scope,
      quantity: 1,
      remainingUses: usesLeft,
      instanceIds: [id],
      instanceCreated: { [id]: bought },
      ...(effect ? { effect } : {}),
    },
  ];
}

/** The backpack with these units in its rows. */
function bag(rows: Partial<Record<keyof BagLayout, string[]>>): BagLayout {
  return {
    PRACTICAL: rows.PRACTICAL ?? [],
    THEORETICAL: rows.THEORETICAL ?? [],
    EXERCISES_ONLY: rows.EXERCISES_ONLY ?? [],
  };
}

const MONDAY = '2026-10-19T10:00:00Z';
const TUESDAY = '2026-10-20T10:00:00Z';

describe('spareUnits', () => {
  it('keeps the shield bought first and leaves the other one as a spare', () => {
    const items = new Map([
      unit('old', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('new', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', TUESDAY),
    ]);

    expect([...spareUnits(bag({ PRACTICAL: ['new', 'old'] }), items)]).toEqual(['new']);
  });

  it('breaks a tie on the purchase date with the uses left, fewer first', () => {
    const items = new Map([
      unit('worn', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY, 1),
      unit('fresh', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY, 3),
    ]);

    expect([...spareUnits(bag({ PRACTICAL: ['worn', 'fresh'] }), items)]).toEqual(['fresh']);
  });

  it('breaks a tie on the date and the uses left with the id', () => {
    const items = new Map([
      unit('b', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY, 2),
      unit('a', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY, 2),
    ]);

    expect([...spareUnits(bag({ PRACTICAL: ['b', 'a'] }), items)]).toEqual(['b']);
  });

  it('marks no shield as a spare when one of them came without a purchase date', () => {
    const items = new Map([
      unit('dated', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('undated', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', ''),
      unit('xp-old', 'BOOST_XP', 'PRACTICAL_ONLY', MONDAY),
      unit('xp-new', 'BOOST_XP', 'PRACTICAL_ONLY', TUESDAY),
    ]);

    expect([
      ...spareUnits(bag({ PRACTICAL: ['dated', 'undated', 'xp-old', 'xp-new'] }), items),
    ]).toEqual(['xp-new']);
  });

  it('does not make units of different effects compete', () => {
    const items = new Map([
      unit('shield', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('xp', 'BOOST_XP', 'PRACTICAL_ONLY', TUESDAY),
    ]);

    expect(spareUnits(bag({ PRACTICAL: ['shield', 'xp'] }), items).size).toBe(0);
  });

  it('reads the row and not the scope: two general shields in different rows never compete', () => {
    const items = new Map([
      unit('in-practical', 'ABSORB_FAILURE', 'ALL', MONDAY),
      unit('in-theoretical', 'ABSORB_FAILURE', 'ALL', TUESDAY),
    ]);

    expect(
      spareUnits(bag({ PRACTICAL: ['in-practical'], THEORETICAL: ['in-theoretical'] }), items).size,
    ).toBe(0);
  });

  it('keeps a practical shield that loses to an older third-row one, since exams use only it', () => {
    const items = new Map([
      unit('exercises', 'ABSORB_FAILURE', 'NO_EXAMS', MONDAY),
      unit('practical', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', TUESDAY),
    ]);

    expect(
      spareUnits(bag({ PRACTICAL: ['practical'], EXERCISES_ONLY: ['exercises'] }), items).size,
    ).toBe(0);
  });

  it('keeps a third-row shield that loses in practical challenges, since theoretical ones use it', () => {
    const items = new Map([
      unit('practical', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('exercises', 'ABSORB_FAILURE', 'NO_EXAMS', TUESDAY),
    ]);

    expect(
      spareUnits(bag({ PRACTICAL: ['practical'], EXERCISES_ONLY: ['exercises'] }), items).size,
    ).toBe(0);
  });

  it('leaves the newer of two third-row units as a spare', () => {
    const items = new Map([
      unit('old', 'BOOST_XP', 'NO_EXAMS', MONDAY),
      unit('new', 'BOOST_XP', 'NO_EXAMS', TUESDAY),
    ]);

    expect([...spareUnits(bag({ EXERCISES_ONLY: ['old', 'new'] }), items)]).toEqual(['new']);
  });

  it('never marks units with no effect', () => {
    const items = new Map([
      unit('plain-a', undefined, 'ALL', MONDAY),
      unit('plain-b', undefined, 'ALL', TUESDAY),
    ]);

    expect(spareUnits(bag({ PRACTICAL: ['plain-a', 'plain-b'] }), items).size).toBe(0);
  });

  it('reads only the units in the backpack, free slots included', () => {
    const items = new Map([
      unit('old', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('new', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', TUESDAY),
    ]);
    const layout: BagLayout = {
      PRACTICAL: ['new', null, null],
      THEORETICAL: [],
      EXERCISES_ONLY: [],
    };

    expect(spareUnits(layout, items).size).toBe(0);
  });
});

describe('unitsForChallenge', () => {
  function owned(
    id: string,
    effect: string | null,
    row: BagRow | null,
    bought: string,
    status = 'EQUIPPED',
  ): OwnedUnit {
    return {
      itemInstanceId: id,
      status,
      itemEffect: effect,
      equippedRow: row,
      createdDatetime: bought,
      remainingUses: 1,
    };
  }

  const ids = (units: OwnedUnit[]): string[] => units.map(unit => unit.itemInstanceId);

  it('takes the units whose backpack row applies, one per effect, oldest first', () => {
    const units = [
      owned('new-shield', 'ABSORB_FAILURE', 'THEORETICAL', TUESDAY),
      owned('old-shield', 'ABSORB_FAILURE', 'PRACTICAL', MONDAY),
      owned('theory', 'BOOST_XP', 'THEORETICAL', MONDAY),
      owned('exercises', 'BOOST_COINS', 'EXERCISES_ONLY', MONDAY),
      owned('bag', 'BOOST_TIME', null, MONDAY, 'AVAILABLE'),
    ];

    expect(ids(unitsForChallenge(units, 'PRACTICAL'))).toEqual(['exercises', 'old-shield']);
    expect(ids(unitsForChallenge(units, 'THEORETICAL'))).toEqual([
      'exercises',
      'theory',
      'new-shield',
    ]);
    expect(ids(unitsForChallenge(units, 'PRACTICAL', true))).toEqual(['old-shield']);
  });

  it('takes every unit with no effect, and none without a row it knows', () => {
    const units = [
      owned('a', null, 'THEORETICAL', MONDAY),
      owned('b', null, 'THEORETICAL', TUESDAY),
      owned('loose', null, null, MONDAY),
      owned('odd', null, 'EXAMS' as BagRow, MONDAY),
    ];

    expect(ids(unitsForChallenge(units, 'THEORETICAL'))).toEqual(['a', 'b']);
  });
});
