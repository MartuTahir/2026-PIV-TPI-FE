/**
 * Pure Argentine Truco scoreboard ("anotador") matchstick breakdown.
 *
 * Each square holds up to 5 matchsticks:
 * - 0: top horizontal
 * - 1: right vertical
 * - 2: bottom horizontal
 * - 3: left vertical
 * - 4: diagonal slash (completing the square of 5)
 */

/** Maximum matchsticks in a single square ("cuadradito"). */
export const STICKS_PER_SQUARE = 5;

/** Threshold between "malas" (first 15) and "buenas" (second 15) in a 30-point match. */
export const MALAS_LIMIT = 15;

/** Visual state of one 5-stick square on the scoreboard. */
export interface StickSquare {
  /** Zero-based index of this square within its section or column. */
  readonly index: number;
  /** Number of sticks drawn in this square (`1..5`). */
  readonly count: number;
  /** Ordered visibility flags for `[top, right, bottom, left, diagonal]`. */
  readonly sides: readonly [boolean, boolean, boolean, boolean, boolean];
  /** True when all 5 sticks are drawn. */
  readonly complete: boolean;
}

/** Malas / buenas split for a column of the scoreboard. */
export interface ScoreboardSections {
  /** Whether the horizontal "malas / buenas" divider applies (`target === 30`). */
  readonly hasDivider: boolean;
  /** First section (up to 15 in a 30-point game, or all points otherwise). */
  readonly malas: readonly StickSquare[];
  /** Second section (points above 15 when `target === 30`, otherwise empty). */
  readonly buenas: readonly StickSquare[];
  /** Normalized non-negative integer score. */
  readonly total: number;
}

/**
 * Breaks a non-negative score into 5-stick matchstick squares.
 *
 * Examples:
 * - `sticksFor(0)` -> `[]`
 * - `sticksFor(3)` -> `[{ index: 0, count: 3, sides: [true, true, true, false, false], complete: false }]`
 * - `sticksFor(12)` -> `[5, 5, 2]`
 */
export function sticksFor(points: number): readonly StickSquare[] {
  const safe = normalizePoints(points);
  if (safe === 0) return [];

  const squares: StickSquare[] = [];
  let remaining = safe;
  let index = 0;

  while (remaining > 0) {
    const count = Math.min(STICKS_PER_SQUARE, remaining);
    squares.push({
      index,
      count,
      sides: [count >= 1, count >= 2, count >= 3, count >= 4, count >= 5],
      complete: count === STICKS_PER_SQUARE,
    });
    remaining -= count;
    index++;
  }

  return squares;
}

/**
 * Splits a team's points into "malas" (first 15) and "buenas" (remaining up to target)
 * when playing to 30 points. For 15-point (or custom-target) matches, all sticks live in
 * `malas` and `hasDivider` is `false`.
 */
export function splitMalasBuenas(points: number, targetPoints: number): ScoreboardSections {
  const total = normalizePoints(points);
  const hasDivider = targetPoints === 30;
  if (!hasDivider) {
    return {
      hasDivider: false,
      malas: sticksFor(total),
      buenas: [],
      total,
    };
  }

  const malasPoints = Math.min(total, MALAS_LIMIT);
  const buenasPoints = Math.max(0, total - MALAS_LIMIT);
  return {
    hasDivider: true,
    malas: sticksFor(malasPoints),
    buenas: sticksFor(buenasPoints),
    total,
  };
}

function normalizePoints(points: number): number {
  if (!Number.isFinite(points) || points <= 0) return 0;
  return Math.floor(points);
}
