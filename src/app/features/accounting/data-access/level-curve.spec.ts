import { levelFromXp } from './level-curve';

describe('levelFromXp', () => {
  it('starts at level 1 with no XP', () => {
    expect(levelFromXp(0)).toEqual({ totalXp: 0, level: 1, currentXp: 0, levelXp: 500 });
  });

  it('reaches a level exactly at its threshold', () => {
    expect(levelFromXp(500)).toEqual({ totalXp: 500, level: 2, currentXp: 0, levelXp: 700 });
  });

  it('draws the XP inside the current level', () => {
    expect(levelFromXp(3600)).toEqual({ totalXp: 3600, level: 5, currentXp: 100, levelXp: 1700 });
  });

  it('keeps the last level with a full bar', () => {
    expect(levelFromXp(18000)).toEqual({
      totalXp: 18000,
      level: 10,
      currentXp: 1000,
      levelXp: 1000,
    });
  });
});
