import { describe, expect, it } from 'vitest';

import { splitMalasBuenas, sticksFor } from './truco-scoreboard.logic';

describe('truco-scoreboard.logic', () => {
  describe('sticksFor', () => {
    it('returns an empty list for zero, negative, or non-finite values', () => {
      expect(sticksFor(0)).toEqual([]);
      expect(sticksFor(-4)).toEqual([]);
      expect(sticksFor(Number.NaN)).toEqual([]);
      expect(sticksFor(Number.POSITIVE_INFINITY)).toEqual([]);
    });

    it('builds partial squares of 1 to 4 sticks with sides enabled in clockwise order', () => {
      expect(sticksFor(1)).toEqual([
        { index: 0, count: 1, sides: [true, false, false, false, false], complete: false },
      ]);
      expect(sticksFor(3)).toEqual([
        { index: 0, count: 3, sides: [true, true, true, false, false], complete: false },
      ]);
      expect(sticksFor(4)).toEqual([
        { index: 0, count: 4, sides: [true, true, true, true, false], complete: false },
      ]);
    });

    it('marks a 5-stick square complete with its diagonal', () => {
      expect(sticksFor(5)).toEqual([
        { index: 0, count: 5, sides: [true, true, true, true, true], complete: true },
      ]);
    });

    it('splits multi-square totals into squares of 5 plus remainder', () => {
      const squares = sticksFor(12);
      expect(squares.map(s => s.count)).toEqual([5, 5, 2]);
      expect(squares.map(s => s.index)).toEqual([0, 1, 2]);
      expect(squares[0].complete).toBe(true);
      expect(squares[1].complete).toBe(true);
      expect(squares[2].complete).toBe(false);
      expect(squares[2].sides).toEqual([true, true, false, false, false]);
    });

    it('floors fractional values safely', () => {
      expect(sticksFor(7.9).map(s => s.count)).toEqual([5, 2]);
    });
  });

  describe('splitMalasBuenas', () => {
    it('does not show the malas/buenas divider for 15-point matches', () => {
      const result = splitMalasBuenas(14, 15);
      expect(result.hasDivider).toBe(false);
      expect(result.malas.map(s => s.count)).toEqual([5, 5, 4]);
      expect(result.buenas).toEqual([]);
      expect(result.total).toBe(14);
    });

    it('splits 30-point matches at 15 into malas and buenas', () => {
      const under = splitMalasBuenas(12, 30);
      expect(under.hasDivider).toBe(true);
      expect(under.malas.map(s => s.count)).toEqual([5, 5, 2]);
      expect(under.buenas).toEqual([]);

      const exact = splitMalasBuenas(15, 30);
      expect(exact.malas.map(s => s.count)).toEqual([5, 5, 5]);
      expect(exact.buenas).toEqual([]);

      const over = splitMalasBuenas(23, 30);
      expect(over.malas.map(s => s.count)).toEqual([5, 5, 5]);
      expect(over.buenas.map(s => s.count)).toEqual([5, 3]);
      expect(over.total).toBe(23);
    });
  });
});
