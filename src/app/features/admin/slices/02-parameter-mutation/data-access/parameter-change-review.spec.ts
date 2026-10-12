import { findDifficultiesBelowBase, hasUnsavedChanges } from './parameter-change-review';

describe('findDifficultiesBelowBase', () => {
  const par01 = { easy: 100, medium: 250, hard: 500 };

  it('flags a new difficulty that grants less XP than the lowest base difficulty', () => {
    const next = { ...par01, ultra: 50 };

    expect(findDifficultiesBelowBase('PAR-01', par01, next)).toEqual([
      { key: 'ultra', xp: 50, baseKey: 'easy', baseXp: 100 },
    ]);
  });

  it('does not flag a new difficulty at or above the lowest base difficulty', () => {
    expect(findDifficultiesBelowBase('PAR-01', par01, { ...par01, ultra: 100 })).toEqual([]);
    expect(findDifficultiesBelowBase('PAR-01', par01, { ...par01, ultra: 300 })).toEqual([]);
    expect(findDifficultiesBelowBase('PAR-01', par01, { ...par01, ultra: 9000 })).toEqual([]);
  });

  it('never flags the base difficulties themselves', () => {
    expect(findDifficultiesBelowBase('PAR-01', par01, { easy: 100, medium: 50, hard: 20 })).toEqual(
      [],
    );
  });

  it('uses low as the lowest base difficulty of PAR-02', () => {
    const par02 = { low: 10, medium: 20, high: 30 };

    expect(findDifficultiesBelowBase('PAR-02', par02, { ...par02, tiny: 5 })).toEqual([
      { key: 'tiny', xp: 5, baseKey: 'low', baseXp: 10 },
    ]);
  });

  it('does not ask again for a custom difficulty that was already saved below the base', () => {
    const current = { ...par01, ultra: 50 };

    expect(findDifficultiesBelowBase('PAR-01', current, { ...par01, ultra: 50 })).toEqual([]);
  });

  it('flags a saved custom difficulty again when its XP changes and stays below the base', () => {
    const current = { ...par01, ultra: 50 };

    expect(findDifficultiesBelowBase('PAR-01', current, { ...par01, ultra: 40 })).toEqual([
      { key: 'ultra', xp: 40, baseKey: 'easy', baseXp: 100 },
    ]);
  });

  it('flags every new difficulty below the base, in the order they come', () => {
    const next = { ...par01, ultra: 50, mega: 10 };

    expect(findDifficultiesBelowBase('PAR-01', par01, next).map(item => item.key)).toEqual([
      'ultra',
      'mega',
    ]);
  });

  it('ignores parameters that have no base difficulties', () => {
    expect(
      findDifficultiesBelowBase('PAR-09', { level_1: 0 }, { level_1: 0, level_2: -1 }),
    ).toEqual([]);
    expect(findDifficultiesBelowBase('PAR-03', { mandatory: 100 }, { extra: 1 })).toEqual([]);
  });

  it('ignores values that are not numbers or not an object', () => {
    expect(findDifficultiesBelowBase('PAR-01', par01, { ...par01, ultra: undefined })).toEqual([]);
    expect(findDifficultiesBelowBase('PAR-01', par01, 42)).toEqual([]);
    expect(findDifficultiesBelowBase('PAR-01', par01, null)).toEqual([]);
  });

  it('ignores a value with no base difficulty to compare with', () => {
    expect(findDifficultiesBelowBase('PAR-01', par01, { ultra: 50 })).toEqual([]);
  });
});

describe('hasUnsavedChanges', () => {
  const current = { easy: 100, medium: 250, hard: 500 };

  it('is false when the value is untouched and no reason was typed', () => {
    expect(hasUnsavedChanges(current, { ...current }, '')).toBe(false);
  });

  it('is false when the reason is only spaces', () => {
    expect(hasUnsavedChanges(current, { ...current }, '   ')).toBe(false);
  });

  it('is true when a reason was typed, even if the value is untouched', () => {
    expect(hasUnsavedChanges(current, { ...current }, 'Ajuste')).toBe(true);
  });

  it('is true when a number changed', () => {
    expect(hasUnsavedChanges(current, { ...current, easy: 120 }, '')).toBe(true);
  });

  it('is true when an option was added', () => {
    expect(hasUnsavedChanges(current, { ...current, test: 11111 }, '')).toBe(true);
  });

  it('is true when an option was removed', () => {
    expect(hasUnsavedChanges({ ...current, test: 11111 }, { ...current }, '')).toBe(true);
  });

  it('is false when the same options come in another order', () => {
    expect(hasUnsavedChanges(current, { hard: 500, easy: 100, medium: 250 }, '')).toBe(false);
  });

  it('compares scalar values', () => {
    expect(hasUnsavedChanges(3, 3, '')).toBe(false);
    expect(hasUnsavedChanges(3, 4, '')).toBe(true);
    expect(hasUnsavedChanges('mensual', 'anual', '')).toBe(true);
  });

  it('treats a cleared number as a change', () => {
    expect(hasUnsavedChanges(3, undefined, '')).toBe(true);
  });

  describe('with a level curve saved as a list', () => {
    const curve = [0, 250, 600];

    it('is false when the items are the same', () => {
      expect(hasUnsavedChanges(curve, [0, 250, 600], '')).toBe(false);
    });

    it('is true when an item changed', () => {
      expect(hasUnsavedChanges(curve, [0, 300, 600], '')).toBe(true);
    });

    it('is true when an item was removed', () => {
      expect(hasUnsavedChanges(curve, [0, 250], '')).toBe(true);
    });

    it('is true when an item was added', () => {
      expect(hasUnsavedChanges([0, 250], [0, 250, 600], '')).toBe(true);
    });

    it('is true when the same items come in another order', () => {
      expect(hasUnsavedChanges(curve, [0, 600, 250], '')).toBe(true);
    });

    it('is false when the same level objects come again', () => {
      const levels = [
        { level: 1, xp: 0 },
        { level: 2, xp: 250 },
      ];

      expect(hasUnsavedChanges(levels, structuredClone(levels), '')).toBe(false);
    });

    it('is true when the XP of a level object changed', () => {
      const levels = [
        { level: 1, xp: 0 },
        { level: 2, xp: 250 },
      ];
      const next = [
        { level: 1, xp: 0 },
        { level: 2, xp: 300 },
      ];

      expect(hasUnsavedChanges(levels, next, '')).toBe(true);
    });
  });

  it('never treats a list and an object as the same value', () => {
    expect(hasUnsavedChanges([0, 250], { 0: 0, 1: 250 }, '')).toBe(true);
  });

  it('is false when a saved 0 is typed again as -0', () => {
    expect(hasUnsavedChanges(0, -0, '')).toBe(false);
  });
});
