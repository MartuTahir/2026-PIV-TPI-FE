import { GradeScale, convertScaleCents, formatCents } from './grade-scale';

/**
 * Points of one question of a quiz being composed: what the professor sees in its field and
 * whether that value is fixed by hand or filled in automatically.
 */
export interface QuizPointsEntry {
  /** The points as typed, in the quiz scale ("12,5"). */
  pointsInput: string;
  /** True once the professor typed the value: it stays put while the rest is redistributed. */
  locked: boolean;
}

/** Up to 3 integer digits and 2 decimals, with comma or dot. */
export const POINTS_PATTERN = /^-?\d{1,3}([.,]\d{1,2})?$/;

/**
 * Cents of a points text; 0 when it is not a number.
 * @param raw the points as typed
 * @returns the value in cents
 */
export const toCents = (raw: string): number => {
  const parsed = Number(raw.replace(',', '.'));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
};

/** Cents a fixed value takes from the pool: only a valid, positive amount counts. */
const fixedCents = (raw: string): number => {
  const trimmed = raw.trim();
  if (!POINTS_PATTERN.test(trimmed)) return 0;
  const cents = toCents(trimmed);
  return cents > 0 ? cents : 0;
};

/**
 * Splits what the fixed questions leave of the full score between the automatic ones, in
 * equal parts; the leftover cents go to the first ones so the total is exact. Fixed values
 * are never touched. With nothing left, the automatic questions get 0 and the quiz reports it.
 * @param entries the questions, in order
 * @param fullScore the full score of the quiz, in cents
 * @returns the same entries with the automatic points filled in
 */
export function rebalancePoints<T extends QuizPointsEntry>(
  entries: readonly T[],
  fullScore: number,
): T[] {
  const automatic = entries.filter(entry => !entry.locked).length;
  if (automatic === 0) return [...entries];
  const fixed = entries.reduce(
    (sum, entry) => sum + (entry.locked ? fixedCents(entry.pointsInput) : 0),
    0,
  );
  const pool = Math.max(0, fullScore - fixed);
  const base = Math.floor(pool / automatic);
  let leftover = pool - base * automatic;
  return entries.map(entry => {
    if (entry.locked) return entry;
    const cents = base + (leftover > 0 ? 1 : 0);
    if (leftover > 0) leftover--;
    return { ...entry, pointsInput: formatCents(cents) };
  });
}

/**
 * Moves the fixed values to another scale, keeping their weight, and refills the rest.
 * @param entries the questions, in order
 * @param from the scale the values are written in
 * @param to the new scale
 * @returns the entries in the new scale
 */
export function convertPointsScale<T extends QuizPointsEntry>(
  entries: readonly T[],
  from: GradeScale,
  to: GradeScale,
): T[] {
  const converted = entries.map(entry =>
    entry.locked && POINTS_PATTERN.test(entry.pointsInput.trim())
      ? {
          ...entry,
          pointsInput: formatCents(convertScaleCents(toCents(entry.pointsInput), from, to)),
        }
      : entry,
  );
  return rebalancePoints(converted, to * 100);
}
