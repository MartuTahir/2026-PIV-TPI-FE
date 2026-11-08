import type { AccountingItem, ItemScope } from './accounting.models';
import type { BagLayout, BagRow } from './equip-layout';
import {
  challengeAllowsEffect,
  spareUnits,
  unitsBlockedByChallenge,
  unitsForChallenge,
  unitsInOtherRow,
  type OwnedUnit,
} from './item-use';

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

  it('leaves out the units whose effect the node does not allow, before keeping one per effect', () => {
    const units = [
      owned('old-xp', 'BOOST_XP', 'THEORETICAL', MONDAY),
      owned('shield', 'ABSORB_FAILURE', 'THEORETICAL', TUESDAY),
      owned('coins', 'BOOST_COINS', 'EXERCISES_ONLY', MONDAY),
      owned('plain', null, 'THEORETICAL', MONDAY),
    ];
    const rules = { itemsAllowed: true, allowedEffects: ['SHIELD'] };

    expect(ids(unitsForChallenge(units, 'THEORETICAL', false, rules))).toEqual(['shield']);
    expect(ids(unitsBlockedByChallenge(units, 'THEORETICAL', false, rules))).toEqual([
      'old-xp',
      'coins',
      'plain',
    ]);
  });

  it('blocks every unit whose row applies when the challenge takes no items', () => {
    const units = [
      owned('theory', 'BOOST_XP', 'THEORETICAL', MONDAY),
      owned('practical', 'ABSORB_FAILURE', 'PRACTICAL', MONDAY),
    ];
    const rules = { itemsAllowed: false };

    expect(unitsForChallenge(units, 'THEORETICAL', false, rules)).toEqual([]);
    expect(ids(unitsBlockedByChallenge(units, 'THEORETICAL', false, rules))).toEqual(['theory']);
  });

  describe('with the cap of the item policy', () => {
    const WEDNESDAY = '2026-10-21T10:00:00Z';
    const units = [
      owned('wed', 'BOOST_COINS', 'THEORETICAL', WEDNESDAY),
      owned('mon', 'ABSORB_FAILURE', 'THEORETICAL', MONDAY),
      owned('tue', 'BOOST_XP', 'THEORETICAL', TUESDAY),
    ];

    const cases: [number, string[], string[]][] = [
      [0, [], ['mon', 'tue', 'wed']],
      [1, ['mon'], ['tue', 'wed']],
      [2, ['mon', 'tue'], ['wed']],
      [3, ['mon', 'tue', 'wed'], []],
      [10, ['mon', 'tue', 'wed'], []],
    ];
    for (const [cap, taken, left] of cases) {
      it(`with a cap of ${cap} keeps the oldest effects and blocks the rest`, () => {
        const rules = { itemsAllowed: true, maxItems: cap };

        expect(ids(unitsForChallenge(units, 'THEORETICAL', false, rules))).toEqual(taken);
        expect(ids(unitsBlockedByChallenge(units, 'THEORETICAL', false, rules))).toEqual(left);
      });
    }

    it('has no cap when it is absent or null', () => {
      expect(unitsForChallenge(units, 'THEORETICAL', false, { maxItems: null }).length).toBe(3);
      expect(unitsForChallenge(units, 'THEORETICAL', false, {}).length).toBe(3);
      expect(unitsBlockedByChallenge(units, 'THEORETICAL', false, { maxItems: null })).toEqual([]);
    });

    it('treats a negative cap as no cap, since Accounting never receives one', () => {
      expect(unitsForChallenge(units, 'THEORETICAL', false, { maxItems: -1 }).length).toBe(3);
    });

    it('counts effects: a spare unit of the same effect neither fills the cap nor is blocked', () => {
      const withSpare = [...units, owned('spare', 'ABSORB_FAILURE', 'THEORETICAL', TUESDAY)];
      const rules = { maxItems: 2 };

      expect(ids(unitsForChallenge(withSpare, 'THEORETICAL', false, rules))).toEqual([
        'mon',
        'tue',
      ]);
      expect(ids(unitsBlockedByChallenge(withSpare, 'THEORETICAL', false, rules))).toEqual(['wed']);
    });

    it('cuts after the effect filter, and lists the units blocked by effect first', () => {
      const rules = { allowedEffects: ['BOOST_XP', 'BOOST_COINS'], maxItems: 1 };

      expect(ids(unitsForChallenge(units, 'THEORETICAL', false, rules))).toEqual(['tue']);
      expect(ids(unitsBlockedByChallenge(units, 'THEORETICAL', false, rules))).toEqual([
        'mon',
        'wed',
      ]);
    });

    it('counts units without effect against the cap, as Accounting does', () => {
      const plain = [
        owned('a', null, 'THEORETICAL', MONDAY),
        owned('b', null, 'THEORETICAL', TUESDAY),
      ];

      expect(ids(unitsForChallenge(plain, 'THEORETICAL', false, { maxItems: 1 }))).toEqual(['a']);
      expect(ids(unitsBlockedByChallenge(plain, 'THEORETICAL', false, { maxItems: 1 }))).toEqual([
        'b',
      ]);
    });

    it('does not cut units whose row leaves them out', () => {
      const mixed = [...units, owned('practical', 'BOOST_TIME', 'PRACTICAL', MONDAY)];

      expect(ids(unitsBlockedByChallenge(mixed, 'THEORETICAL', false, { maxItems: 3 }))).toEqual(
        [],
      );
    });

    it('leaves the exercises-only row out of an exam before the cap', () => {
      const rows = [
        owned('x', 'BOOST_COINS', 'EXERCISES_ONLY', MONDAY),
        owned('t', 'BOOST_XP', 'THEORETICAL', TUESDAY),
      ];

      expect(ids(unitsForChallenge(rows, 'THEORETICAL', true, { maxItems: 1 }))).toEqual(['t']);
      expect(ids(unitsForChallenge(rows, 'THEORETICAL', false, { maxItems: 1 }))).toEqual(['x']);
    });
  });
});

describe('unitsInOtherRow', () => {
  function equipped(
    id: string,
    effect: string | null,
    row: BagRow,
    scope: ItemScope,
    bought = MONDAY,
  ): OwnedUnit {
    return {
      itemInstanceId: id,
      status: 'EQUIPPED',
      itemEffect: effect,
      equippedRow: row,
      createdDatetime: bought,
      remainingUses: 2,
      applicableChallengeScope: scope,
    };
  }

  const ids = (units: OwnedUnit[]): string[] => units.map(unit => unit.itemInstanceId);

  it('names a general shield equipped in Prácticos before a theoretical challenge (#2436)', () => {
    const units = [equipped('shield', 'ABSORB_FAILURE', 'PRACTICAL', 'ALL')];

    expect(unitsForChallenge(units, 'THEORETICAL')).toEqual([]);
    expect(ids(unitsInOtherRow(units, 'THEORETICAL', false))).toEqual(['shield']);
    // In its own row it goes in: nothing to move.
    expect(unitsInOtherRow(units, 'PRACTICAL', false)).toEqual([]);
  });

  it('leaves out the items that cannot move to the row of the challenge', () => {
    const units = [
      equipped('practical', 'ABSORB_FAILURE', 'PRACTICAL', 'PRACTICAL_ONLY'),
      equipped('exercises', 'BOOST_XP', 'EXERCISES_ONLY', 'NO_EXAMS'),
      equipped('unknown-scope', 'BOOST_COINS', 'PRACTICAL', 'ODD' as ItemScope),
      {
        ...equipped('no-scope', 'BOOST_COINS', 'PRACTICAL', 'ALL'),
        applicableChallengeScope: null,
      },
    ];

    // The exercises-only row does not go into an exam, and no other row takes that item.
    expect(unitsInOtherRow(units, 'THEORETICAL', true)).toEqual([]);
    expect(unitsInOtherRow(units, 'THEORETICAL', false)).toEqual([]);
  });

  it('leaves out an effect that already goes in from the row of the challenge', () => {
    const units = [
      equipped('in-row', 'ABSORB_FAILURE', 'THEORETICAL', 'ALL', TUESDAY),
      equipped('elsewhere', 'ABSORB_FAILURE', 'PRACTICAL', 'ALL'),
      equipped('xp', 'BOOST_XP', 'PRACTICAL', 'ALL'),
      equipped('xp-twin', 'BOOST_XP', 'PRACTICAL', 'ALL', TUESDAY),
    ];

    // One unit of an effect goes in: the second XP scroll would be a spare after the move too.
    expect(ids(unitsInOtherRow(units, 'THEORETICAL', false))).toEqual(['xp']);
  });

  it('follows the rules of the challenge: its effects, whether it takes items and its cap', () => {
    const units = [
      equipped('in-row', 'BOOST_COINS', 'THEORETICAL', 'ALL'),
      equipped('shield', 'ABSORB_FAILURE', 'PRACTICAL', 'ALL'),
      equipped('xp', 'BOOST_XP', 'PRACTICAL', 'ALL'),
    ];

    expect(
      ids(
        unitsInOtherRow(units, 'THEORETICAL', false, { allowedEffects: ['SHIELD', 'BOOST_COINS'] }),
      ),
    ).toEqual(['shield']);
    expect(unitsInOtherRow(units, 'THEORETICAL', false, { itemsAllowed: false })).toEqual([]);
    // The coins boost already fills a cap of one: moving another item would not let it in.
    expect(unitsInOtherRow(units, 'THEORETICAL', false, { maxItems: 1 })).toEqual([]);
    // A cap of two leaves room for one of them.
    expect(ids(unitsInOtherRow(units, 'THEORETICAL', false, { maxItems: 2 }))).toEqual(['shield']);
    expect(ids(unitsInOtherRow(units, 'THEORETICAL', false, { maxItems: 3 }))).toEqual([
      'shield',
      'xp',
    ]);
  });

  it('reads only equipped units', () => {
    const units = [
      { ...equipped('bag', 'ABSORB_FAILURE', 'PRACTICAL', 'ALL'), status: 'AVAILABLE' },
      { ...equipped('in-use', 'ABSORB_FAILURE', 'PRACTICAL', 'ALL'), status: 'RESERVED' },
    ];

    expect(unitsInOtherRow(units, 'THEORETICAL', false)).toEqual([]);
  });
});

describe('challengeAllowsEffect', () => {
  it('reads the Motor and Accounting names of an effect as the same one', () => {
    expect(challengeAllowsEffect({ allowedEffects: ['ABSORB_FAILURE'] }, 'ABSORB_FAILURE')).toBe(
      true,
    );
    expect(challengeAllowsEffect({ allowedEffects: ['SHIELD'] }, 'ABSORB_FAILURE')).toBe(true);
    expect(challengeAllowsEffect({ allowedEffects: ['XP_MULTIPLIER'] }, 'BOOST_XP')).toBe(true);
    expect(challengeAllowsEffect({ allowedEffects: ['COIN_MULTIPLIER'] }, 'BOOST_COINS')).toBe(
      true,
    );
    expect(challengeAllowsEffect({ allowedEffects: ['XP_MULTIPLIER'] }, 'BOOST_COINS')).toBe(false);
  });

  it('allows everything without rules, and nothing when the challenge takes no items', () => {
    expect(challengeAllowsEffect({}, 'BOOST_XP')).toBe(true);
    expect(challengeAllowsEffect({}, null)).toBe(true);
    expect(challengeAllowsEffect({ itemsAllowed: null }, 'BOOST_XP')).toBe(true);
    expect(challengeAllowsEffect({ itemsAllowed: false }, 'BOOST_XP')).toBe(false);
  });

  it('lets in no unit when the node allows no effect, nor one without effect under a list', () => {
    expect(challengeAllowsEffect({ allowedEffects: [] }, 'BOOST_XP')).toBe(false);
    expect(challengeAllowsEffect({ allowedEffects: ['SHIELD'] }, null)).toBe(false);
  });
});
