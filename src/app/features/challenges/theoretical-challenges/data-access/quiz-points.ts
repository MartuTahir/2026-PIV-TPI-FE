import { formatCents, GradeScale } from './grade-scale';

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

/** Most the points of a quiz may drift from the full score: 0,05, in cents. */
const MAX_SUM_TOLERANCE_CENTS = 5;

/** The full score the tolerance is measured on, in cents. */
const FULL_SCORE_CENTS = 10000;

/**
 * How far the points of N questions may stay from the full score, in cents on 100: 0,005 per
 * question up to 0,05. Whole cents only, so N/2 cents become floor(N/2).
 * @param questions how many questions the quiz has
 * @returns the tolerance in cents on 100
 */
export const sumToleranceCents = (questions: number): number =>
  Math.min(Math.floor(questions / 2), MAX_SUM_TOLERANCE_CENTS);

/**
 * Whether the points add up to the full score within the tolerance the backend accepts, which
 * then normalises the grade. Compared on 100 in whole cents, so no float drift.
 * @param totalCents the sum of the points, in cents of the scale
 * @param fullScoreCents the full score, in cents of the scale
 * @param questions how many questions the quiz has
 * @param scale the scale the points are typed in
 * @returns true when the difference is within the tolerance
 */
export const isWithinSumTolerance = (
  totalCents: number,
  fullScoreCents: number,
  questions: number,
  scale: GradeScale,
): boolean => Math.abs(totalCents - fullScoreCents) * (100 / scale) <= sumToleranceCents(questions);

/**
 * The step of the points choices, in cents: half a point. Small enough for both scales (1,5 or 3
 * out of 10; 7,5 or 12 out of 100), so the select never takes away a value the professor could type.
 */
const POINTS_CHOICE_STEP_CENTS = 50;

/**
 * The values a question's points can take from its select: every 0,50 up to the most it may take,
 * the even share of the full score when it fits, and the current value even when it is off the list.
 * @param currentCents the value the question has now, in cents of the scale; null when it has none
 * @param maxCents the most the question may take, in cents of the scale
 * @param evenShareCents the even share of the full score, in cents of the scale
 * @returns the values in cents, ascending and without repeats
 */
export function pointsChoices(
  currentCents: number | null,
  maxCents: number,
  evenShareCents: number,
): number[] {
  const choices = new Set<number>();
  for (let cents = POINTS_CHOICE_STEP_CENTS; cents <= maxCents; cents += POINTS_CHOICE_STEP_CENTS) {
    choices.add(cents);
  }
  if (evenShareCents > 0 && evenShareCents <= maxCents) choices.add(evenShareCents);
  if (currentCents !== null && currentCents > 0) choices.add(currentCents);
  return [...choices].sort((a, b) => a - b);
}

/**
 * Splits what the fixed questions leave of the full score between the automatic ones, each one
 * getting the same amount rounded to the cent. The total is not forced to the full score: the
 * rounding can leave it a cent or two off, which the tolerance accepts (33,33 x 3 is 99,99).
 * Fixed values are never touched. With nothing left, the automatic questions get 0 and the quiz
 * reports it.
 * @param entries the questions, in order
 * @param fullScore the full score of the quiz, in cents
 * @param locale the locale the filled-in points are written in
 * @returns the same entries with the automatic points filled in
 */
export function rebalancePoints<T extends QuizPointsEntry>(
  entries: readonly T[],
  fullScore: number,
  locale?: string,
): T[] {
  const automatic = entries.filter(entry => !entry.locked).length;
  if (automatic === 0) return [...entries];
  const fixed = entries.reduce(
    (sum, entry) => sum + (entry.locked ? fixedCents(entry.pointsInput) : 0),
    0,
  );
  const pool = Math.max(0, fullScore - fixed);
  // Half up, in whole cents: (2 x pool + automatic) / (2 x automatic), rounded down.
  const share = Math.floor((2 * pool + automatic) / (2 * automatic));
  // With many questions the equal rounded shares can drift past what the backend accepts (22 x 4,55);
  // only then the leftover cents are handed out one by one so the total stays exact.
  const allowedDrift = Math.floor(
    (fullScore * sumToleranceCents(entries.length)) / FULL_SCORE_CENTS,
  );
  const spread = Math.abs(share * automatic - pool) > allowedDrift;
  const base = Math.floor(pool / automatic);
  let leftover = pool - base * automatic;
  return entries.map(entry => {
    if (entry.locked) return entry;
    const cents = spread ? base + (leftover > 0 ? 1 : 0) : share;
    if (spread && leftover > 0) leftover--;
    return { ...entry, pointsInput: formatCents(cents, locale) };
  });
}
