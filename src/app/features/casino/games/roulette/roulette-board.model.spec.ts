import { describe, expect, it } from 'vitest';

import { RouletteConfig } from '../../data-access/casino.models';
import {
  ROULETTE_COLUMN_SPOTS,
  ROULETTE_DOZEN_SPOTS,
  ROULETTE_GRID_ROWS,
  ROULETTE_OUTSIDE_SPOTS,
  ROULETTE_ZERO_SPOT,
  addChipToBoard,
  amountAtSpot,
  applyRoulettePlay,
  chipColorTier,
  createSpot,
  deriveChipDenominations,
  doubleBoard,
  feltSpotWorldPosition,
  removeChipFromBoard,
  totalBoardStake,
} from './roulette-board.model';

const CONFIG: RouletteConfig = {
  minBuyIn: 10,
  maxBuyIn: 500,
  maxCashOut: 1000,
  minBet: 5,
  maxBetPerSpin: 100,
  maxBetByType: {
    STRAIGHT: 20,
    RED: 60,
  },
  payoutByType: {
    STRAIGHT: 35,
    RED: 1,
    BLACK: 1,
    DOZEN: 2,
    COLUMN: 2,
    EVEN: 1,
    ODD: 1,
  },
};

describe('roulette-board.model', () => {
  it('builds the classic 3x12 European grid aligned with backend column numbers', () => {
    expect(ROULETTE_GRID_ROWS).toHaveLength(3);
    expect(ROULETTE_GRID_ROWS[0].map(c => c.number)).toEqual([
      3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36,
    ]);
    expect(ROULETTE_GRID_ROWS[1].map(c => c.number)).toEqual([
      2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35,
    ]);
    expect(ROULETTE_GRID_ROWS[2].map(c => c.number)).toEqual([
      1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34,
    ]);
    // Backend RouletteEngine: (number - 1) % 3 + 1 => top row is column 3, bottom row is column 1.
    expect(ROULETTE_COLUMN_SPOTS.map(s => s.selection)).toEqual([3, 2, 1]);
    expect(ROULETTE_DOZEN_SPOTS.map(s => s.selection)).toEqual([1, 2, 3]);
    expect(ROULETTE_OUTSIDE_SPOTS.map(s => s.type)).toEqual([
      'LOW',
      'EVEN',
      'RED',
      'BLACK',
      'ODD',
      'HIGH',
    ]);
  });

  it('derives 4–5 usable chip denominations from minBet and maxBetPerSpin', () => {
    const standard = deriveChipDenominations(1, 500);
    expect(standard.length).toBeGreaterThanOrEqual(4);
    expect(standard.length).toBeLessThanOrEqual(5);
    expect(standard[0]).toBe(1);
    expect(standard.every(d => d >= 1 && d <= 500)).toBe(true);

    const mid = deriveChipDenominations(5, 100);
    expect(mid.length).toBeGreaterThanOrEqual(4);
    expect(mid.length).toBeLessThanOrEqual(5);
    expect(mid[0]).toBe(5);
    expect(mid.every(d => d >= 5 && d <= 100)).toBe(true);

    expect(deriveChipDenominations(10, 10)).toEqual([10]);
  });

  it('only offers standard casino chips clipped to the room limits', () => {
    expect(deriveChipDenominations(1, 10)).toEqual([1, 5, 10]);
    expect(deriveChipDenominations(5, 100)).toEqual([5, 10, 25, 50, 100]);
    expect(deriveChipDenominations(3, 4)).toEqual([3]);
  });

  it('always offers a chip of the room minBet first, even off the standard ladder', () => {
    const chips = deriveChipDenominations(3, 100);
    expect(chips[0]).toBe(3);
    expect(chips.length).toBeLessThanOrEqual(5);
    expect(chips.every(d => d >= 3 && d <= 100)).toBe(true);
  });

  it('maps denominations to standard European clay-chip color tiers', () => {
    expect(chipColorTier(1)).toBe('white');
    expect(chipColorTier(5)).toBe('red');
    expect(chipColorTier(25)).toBe('green');
    expect(chipColorTier(100)).toBe('black');
    expect(chipColorTier(500)).toBe('purple');
    expect(chipColorTier(1000)).toBe('orange');
  });

  it('adds, accumulates, removes chips and tracks totals', () => {
    const spot17 = createSpot('STRAIGHT', 17);
    const spotRed = createSpot('RED');

    const step1 = addChipToBoard([], spot17, 5, CONFIG, 80);
    expect(step1.ok).toBe(true);
    expect(totalBoardStake(step1.bets)).toBe(5);
    expect(amountAtSpot(step1.bets, 'STRAIGHT', 17)).toBe(5);

    const step2 = addChipToBoard(step1.bets, spot17, 10, CONFIG, 80);
    expect(step2.ok).toBe(true);
    expect(amountAtSpot(step2.bets, 'STRAIGHT', 17)).toBe(15);

    const step3 = addChipToBoard(step2.bets, spotRed, 25, CONFIG, 80);
    expect(step3.ok).toBe(true);
    expect(totalBoardStake(step3.bets)).toBe(40);

    const afterPartialRemove = removeChipFromBoard(step3.bets, spot17, 5);
    expect(amountAtSpot(afterPartialRemove, 'STRAIGHT', 17)).toBe(10);
    expect(totalBoardStake(afterPartialRemove)).toBe(35);

    const afterFullRemove = removeChipFromBoard(afterPartialRemove, spot17, 10);
    expect(amountAtSpot(afterFullRemove, 'STRAIGHT', 17)).toBe(0);
    expect(afterFullRemove).toHaveLength(1);
    expect(totalBoardStake(afterFullRemove)).toBe(25);
  });

  it('blocks adding chips when disabled, above type cap, above spin cap, or lacking chips', () => {
    const lowSpot = createSpot('LOW'); // not in CONFIG.payoutByType
    expect(addChipToBoard([], lowSpot, 5, CONFIG, 100)).toMatchObject({
      ok: false,
      reason: 'typeDisabled',
    });

    const spot17 = createSpot('STRAIGHT', 17);
    expect(addChipToBoard([], spot17, 25, CONFIG, 100)).toMatchObject({
      ok: false,
      reason: 'aboveTypeCap',
    });

    const blackSpot = createSpot('BLACK');
    const large = addChipToBoard([], blackSpot, 90, CONFIG, 200);
    expect(large.ok).toBe(true);
    expect(addChipToBoard(large.bets, createSpot('RED'), 15, CONFIG, 200)).toMatchObject({
      ok: false,
      reason: 'aboveSpinCap',
    });

    expect(addChipToBoard([], createSpot('RED'), 50, CONFIG, 30)).toMatchObject({
      ok: false,
      reason: 'insufficientChips',
    });
  });

  it('doubles the board when within limits and rejects without mutating when over limits', () => {
    const initial = [
      { type: 'STRAIGHT' as const, selection: 17, amount: 10 },
      { type: 'RED' as const, amount: 25 },
    ];

    const doubled = doubleBoard(initial, CONFIG, 100);
    expect(doubled.ok).toBe(true);
    expect(totalBoardStake(doubled.bets)).toBe(70);
    expect(amountAtSpot(doubled.bets, 'STRAIGHT', 17)).toBe(20);
    expect(amountAtSpot(doubled.bets, 'RED')).toBe(50);

    // Doubling again violates STRAIGHT cap (40 > 20) and spin cap (140 > 100).
    const blocked = doubleBoard(doubled.bets, CONFIG, 200);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('aboveTypeCap');
    expect(blocked.bets).toEqual(doubled.bets);

    // Insufficient chips blocks doubling.
    const lowChips = doubleBoard(initial, CONFIG, 50);
    expect(lowChips.ok).toBe(false);
    expect(lowChips.reason).toBe('insufficientChips');
  });

  it('validates and merges saved plays through fitRoulettePlay', () => {
    const applied = applyRoulettePlay(
      [
        { type: 'STRAIGHT', selection: 7, amount: 5 },
        { type: 'STRAIGHT', selection: 7, amount: 5 },
        { type: 'DOZEN', selection: 2, amount: 15 },
      ],
      CONFIG,
      50,
    );
    expect(applied.ok).toBe(true);
    expect(applied.bets).toEqual([
      { type: 'STRAIGHT', selection: 7, amount: 10 },
      { type: 'DOZEN', selection: 2, amount: 15 },
    ]);

    const rejected = applyRoulettePlay([{ type: 'HIGH', amount: 10 }], CONFIG, 50);
    expect(rejected.ok).toBe(false);
    expect(rejected.reason).toBe('typeDisabled');
  });

  it('projects every roulette spot inside the 3D oval table bounds', () => {
    const spots = [
      ROULETTE_ZERO_SPOT,
      ...ROULETTE_GRID_ROWS.flat(),
      ...ROULETTE_COLUMN_SPOTS,
      ...ROULETTE_DOZEN_SPOTS,
      ...ROULETTE_OUTSIDE_SPOTS,
    ];
    for (const spot of spots) {
      const point = feltSpotWorldPosition(spot.type, spot.selection, 3.6, 2.2);
      expect(point.x).toBeGreaterThan(-3.6);
      expect(point.x).toBeLessThan(3.6);
      expect(point.z).toBeGreaterThan(-2.2);
      expect(point.z).toBeLessThan(2.2);
    }
  });
});
