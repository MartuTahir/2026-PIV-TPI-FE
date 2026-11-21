import { afterEach, describe, expect, it } from 'vitest';

import {
  CHIP_DIAMETER,
  CHIP_THICKNESS,
  STANDARD_CHIP_DENOMINATIONS,
  clearChipTextureCache,
  collectChips,
  createChipStack,
  disposeChipStack,
  dropChipStack,
  payWinningChips,
  planChipColumns,
  splitIntoChips,
  tossChips,
} from './chip-mesh';

describe('casino-3d chip-mesh', () => {
  afterEach(() => {
    clearChipTextureCache();
  });

  describe('real clay-chip proportions', () => {
    it('matches ~39 mm x 3.3 mm European clay-chip aspect ratio (~12:1)', () => {
      const ratio = CHIP_DIAMETER / CHIP_THICKNESS;
      expect(ratio).toBeGreaterThan(11.5);
      expect(ratio).toBeLessThan(12.2);
    });
  });

  describe('splitIntoChips', () => {
    it('greedily breaks amounts down with the fewest standard chips', () => {
      expect(splitIntoChips(1680)).toEqual([
        { denomination: 1000, count: 1 },
        { denomination: 500, count: 1 },
        { denomination: 100, count: 1 },
        { denomination: 25, count: 3 },
        { denomination: 5, count: 1 },
      ]);

      expect(splitIntoChips(37)).toEqual([
        { denomination: 25, count: 1 },
        { denomination: 5, count: 2 },
        { denomination: 1, count: 2 },
      ]);
    });

    it('supports unsorted or duplicate custom denominations', () => {
      expect(splitIntoChips(17, [1, 10, 5, 5])).toEqual([
        { denomination: 10, count: 1 },
        { denomination: 5, count: 1 },
        { denomination: 1, count: 2 },
      ]);
    });

    it('returns empty array for zero, negative, NaN, or empty denominations', () => {
      expect(splitIntoChips(0)).toEqual([]);
      expect(splitIntoChips(-50)).toEqual([]);
      expect(splitIntoChips(Number.NaN)).toEqual([]);
      expect(splitIntoChips(100, [])).toEqual([]);
      expect(splitIntoChips(100, [-5, 0])).toEqual([]);
    });

    it('floors fractional amounts and never exceeds the requested amount', () => {
      const result = splitIntoChips(29.9, [5, 25]);
      const sum = result.reduce((acc, item) => acc + item.denomination * item.count, 0);
      expect(sum).toBe(25);
    });
  });

  describe('planChipColumns', () => {
    it('splits tall stacks into multiple side-by-side croupier columns', () => {
      const breakdown = [{ denomination: 25, count: 14 }];
      const placements = planChipColumns(breakdown, { maxPerColumn: 10, jitter: 0.006 });

      expect(placements).toHaveLength(14);
      const col0 = placements.filter(p => p.column === 0);
      const col1 = placements.filter(p => p.column === 1);
      expect(col0).toHaveLength(10);
      expect(col1).toHaveLength(4);

      // Columns sit side by side without overlapping (spacing > chip diameter).
      expect(Math.abs(col1[0].x - col0[0].x)).toBeGreaterThan(CHIP_DIAMETER);
      // Chips stack strictly upward by CHIP_THICKNESS.
      expect(col0[0].y).toBeCloseTo(CHIP_THICKNESS / 2, 5);
      expect(col0[1].y - col0[0].y).toBeCloseTo(CHIP_THICKNESS, 5);
    });

    it('keeps subtle jitter within bounds', () => {
      const placements = planChipColumns(splitIntoChips(8, STANDARD_CHIP_DENOMINATIONS), {
        maxPerColumn: 10,
        jitter: 0.008,
      });
      for (const p of placements) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(0.0081);
        expect(Math.abs(p.z)).toBeLessThanOrEqual(0.0081);
      }
    });
  });

  describe('3D chip stack and animations under reducedMotion', () => {
    it('builds one mesh per chip and completes drop/toss/pay/collect at final positions', async () => {
      const bet = createChipStack(35); // 25 + 5 + 5 => 3 chips
      const payout = createChipStack(35);
      expect(bet.children).toHaveLength(3);

      await dropChipStack(bet, { x: 0.5, y: 0, z: 1.2 }, { reducedMotion: true });
      expect(bet.position.x).toBe(0.5);
      expect(bet.position.z).toBe(1.2);

      await tossChips(
        bet,
        { x: 0, y: 0, z: 2.5 },
        { x: 0.2, y: 0, z: 1.0 },
        { reducedMotion: true },
      );
      expect(bet.position.x).toBe(0.2);
      expect(bet.position.z).toBe(1.0);

      await payWinningChips(bet, payout, { x: 0.2, y: 0, z: 2.4 }, { reducedMotion: true });
      expect(bet.position.z).toBe(2.4);
      expect(payout.position.z).toBe(2.4);
      expect(payout.position.x).toBeGreaterThan(bet.position.x);

      await collectChips(
        [bet, payout],
        { x: 0, y: 0, z: -1.4 },
        {
          reducedMotion: true,
          hideOnComplete: true,
        },
      );
      expect(bet.position.z).toBe(-1.4);
      expect(bet.visible).toBe(false);
      expect(payout.visible).toBe(false);

      disposeChipStack(bet);
      disposeChipStack(payout);
    });
  });
});
