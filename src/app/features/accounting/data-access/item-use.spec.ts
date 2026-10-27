import type { AccountingItem, ItemScope } from './accounting.models';
import type { BagLayout } from './equip-layout';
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
    PRACTICAL_ONLY: rows.PRACTICAL_ONLY ?? [],
    THEORETICAL_ONLY: rows.THEORETICAL_ONLY ?? [],
    NO_EXAMS: rows.NO_EXAMS ?? [],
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

    expect([...spareUnits(bag({ PRACTICAL_ONLY: ['new', 'old'] }), items)]).toEqual(['new']);
  });

  it('breaks a tie on the purchase date with the uses left, fewer first', () => {
    const items = new Map([
      unit('worn', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY, 1),
      unit('fresh', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY, 3),
    ]);

    expect([...spareUnits(bag({ PRACTICAL_ONLY: ['worn', 'fresh'] }), items)]).toEqual(['fresh']);
  });

  it('breaks a tie on the date and the uses left with the id', () => {
    const items = new Map([
      unit('b', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY, 2),
      unit('a', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY, 2),
    ]);

    expect([...spareUnits(bag({ PRACTICAL_ONLY: ['b', 'a'] }), items)]).toEqual(['b']);
  });

  it('marks no shield as a spare when one of them came without a purchase date', () => {
    const items = new Map([
      unit('dated', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('undated', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', ''),
      unit('xp-old', 'BOOST_XP', 'PRACTICAL_ONLY', MONDAY),
      unit('xp-new', 'BOOST_XP', 'PRACTICAL_ONLY', TUESDAY),
    ]);

    expect([
      ...spareUnits(bag({ PRACTICAL_ONLY: ['dated', 'undated', 'xp-old', 'xp-new'] }), items),
    ]).toEqual(['xp-new']);
  });

  it('does not make units of different effects compete', () => {
    const items = new Map([
      unit('shield', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('xp', 'BOOST_XP', 'PRACTICAL_ONLY', TUESDAY),
    ]);

    expect(spareUnits(bag({ PRACTICAL_ONLY: ['shield', 'xp'] }), items).size).toBe(0);
  });

  it('keeps a general shield that loses in practical challenges but is the only one in theoretical ones', () => {
    const items = new Map([
      unit('practical', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('general', 'ABSORB_FAILURE', 'ALL', TUESDAY),
    ]);

    expect(
      spareUnits(bag({ PRACTICAL_ONLY: ['practical'], NO_EXAMS: ['general'] }), items).size,
    ).toBe(0);
  });

  it('leaves a practical shield as a spare when an older general one covers every challenge', () => {
    const items = new Map([
      unit('general', 'ABSORB_FAILURE', 'ALL', MONDAY),
      unit('practical', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', TUESDAY),
    ]);

    expect([...spareUnits(bag({ PRACTICAL_ONLY: ['practical', 'general'] }), items)]).toEqual([
      'practical',
    ]);
  });

  it('leaves a no-exams unit as a spare when an older general one covers its challenges', () => {
    const items = new Map([
      unit('general', 'BOOST_XP', 'ALL', MONDAY),
      unit('accessory', 'BOOST_XP', 'NO_EXAMS', TUESDAY),
    ]);

    expect([...spareUnits(bag({ NO_EXAMS: ['general', 'accessory'] }), items)]).toEqual([
      'accessory',
    ]);
  });

  it('never marks units with no effect', () => {
    const items = new Map([
      unit('plain-a', undefined, 'ALL', MONDAY),
      unit('plain-b', undefined, 'ALL', TUESDAY),
    ]);

    expect(spareUnits(bag({ NO_EXAMS: ['plain-a', 'plain-b'] }), items).size).toBe(0);
  });

  it('reads only the units in the backpack, free slots included', () => {
    const items = new Map([
      unit('old', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      unit('new', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', TUESDAY),
    ]);
    const layout: BagLayout = {
      PRACTICAL_ONLY: ['new', null, null],
      THEORETICAL_ONLY: [],
      NO_EXAMS: [],
    };

    expect(spareUnits(layout, items).size).toBe(0);
  });
});

describe('unitsForChallenge', () => {
  function owned(
    id: string,
    effect: string | null,
    scope: ItemScope | null,
    bought: string,
    status = 'EQUIPPED',
  ): OwnedUnit {
    return {
      itemInstanceId: id,
      status,
      itemEffect: effect,
      applicableChallengeScope: scope,
      createdDatetime: bought,
      remainingUses: 1,
    };
  }

  const ids = (units: OwnedUnit[]): string[] => units.map(unit => unit.itemInstanceId);

  it('takes the equipped units whose scope applies, one per effect, oldest first', () => {
    const units = [
      owned('new-shield', 'ABSORB_FAILURE', 'ALL', TUESDAY),
      owned('old-shield', 'ABSORB_FAILURE', 'PRACTICAL_ONLY', MONDAY),
      owned('theory', 'BOOST_XP', 'THEORETICAL_ONLY', MONDAY),
      owned('no-exams', 'BOOST_COINS', 'NO_EXAMS', MONDAY),
      owned('bag', 'BOOST_TIME', 'ALL', MONDAY, 'AVAILABLE'),
    ];

    expect(ids(unitsForChallenge(units, 'PRACTICAL'))).toEqual(['no-exams', 'old-shield']);
    expect(ids(unitsForChallenge(units, 'THEORETICAL'))).toEqual([
      'no-exams',
      'theory',
      'new-shield',
    ]);
    expect(ids(unitsForChallenge(units, 'PRACTICAL', true))).toEqual(['old-shield']);
  });

  it('takes every unit with no effect and reads a missing scope as any challenge', () => {
    const units = [owned('a', null, null, MONDAY), owned('b', null, 'ALL', TUESDAY)];

    expect(ids(unitsForChallenge(units, 'THEORETICAL'))).toEqual(['a', 'b']);
  });
});
