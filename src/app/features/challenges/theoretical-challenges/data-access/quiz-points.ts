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

/** Maximum accepted rounding shortfall from the full score: 0,05 points, in cents. */
const MAX_SUM_TOLERANCE_CENTS = 5;

/** The full score the tolerance is measured on, in cents. */
export const FULL_SCORE_CENTS = 10000;

/**
 * How far the points of N questions may stay from the full score, in cents on 100: 0,005 per
 * question up to 0,05. Whole cents only, so N/2 cents become floor(N/2).
 * @param questions how many questions the quiz has
 * @returns the tolerance in cents on 100
 */
export const sumToleranceCents = (questions: number): number =>
  Math.min(Math.floor(questions / 2), MAX_SUM_TOLERANCE_CENTS);

/**
 * Whether the points add up to the full score within the rounding tolerance. Fixed compositions
 * reject overshoots and normalize shortfalls when building the request; question pools opt into
 * overshoots because their equal per-question share can round above 100. Compared in whole cents.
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
  allowOvershoot = false,
): boolean =>
  (allowOvershoot || totalCents <= fullScoreCents) &&
  Math.abs(totalCents - fullScoreCents) * (100 / scale) <= sumToleranceCents(questions);

/** The value of the points select that opens the free-typed points: not a number, so it never clashes with one. */
export const CUSTOM_POINTS_VALUE = 'custom';

/** Steps a scale offers in its points select: the step is the scale over this, so both scales get 20. */
const POINTS_STEPS_PER_SCALE = 20;

/** The shares of the full score the points select offers, in ten-thousandths: 3333 is 33,33 %, not a third. */
const POINTS_SHARES = [1000, 2000, 2500, 3333, 5000, 7500, 10000];

/**
 * The step of the points select in cents of the scale: 0,50 on a scale of 10, 5 on a scale of 100.
 * @param scale the scale the points are typed in
 * @returns the step in cents of the scale
 */
export const pointsStepCents = (scale: GradeScale): number =>
  (scale * 100) / POINTS_STEPS_PER_SCALE;

/**
 * The values a question's points can take from its select: a step of the scale up to the most the
 * question may take, the usual shares of the full score (10 %, 25 %, 33,33 %...), the even share when
 * it fits, and the current value even when it is off the list.
 * @param currentCents the value the question has now, in cents of the scale; null when it has none
 * @param maxCents the most the question may take, in cents of the scale
 * @param evenShareCents the even share of the full score, in cents of the scale
 * @param scale the scale the points are typed in
 * @returns the values in cents, ascending and without repeats
 */
export function pointsChoices(
  currentCents: number | null,
  maxCents: number,
  evenShareCents: number,
  scale: GradeScale,
): number[] {
  const choices = new Set<number>();
  const offer = (cents: number): void => {
    if (cents > 0 && cents <= maxCents) choices.add(cents);
  };
  const step = pointsStepCents(scale);
  for (let cents = step; cents <= maxCents; cents += step) offer(cents);
  for (const share of POINTS_SHARES) offer(Math.round((scale * 100 * share) / 10000));
  offer(evenShareCents);
  if (currentCents !== null && currentCents > 0) choices.add(currentCents);
  return [...choices].sort((a, b) => a - b);
}

/** Why the text of a points value is not one: empty, not of the pattern, or not above 0. */
export type PointsFormatProblem = 'empty' | 'invalid' | 'notPositive';

/**
 * Checks the text of a points value: that it is written as a number of the pattern and is above 0.
 * @param raw the points as typed
 * @returns the problem, or null when the text is a valid positive amount
 */
export const pointsFormatProblem = (raw: string): PointsFormatProblem | null => {
  const trimmed = raw.trim();
  if (!trimmed) return 'empty';
  if (!POINTS_PATTERN.test(trimmed)) return 'invalid';
  return toCents(trimmed) <= 0 ? 'notPositive' : null;
};

/**
 * Splits what the fixed questions leave of the full score between the automatic ones, each one
 * getting the same amount rounded to the cent. The editor accepts a small shortfall (33,33 x 3 is
 * 99,99), then adds its residual cent to the final question in the save request.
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
  // A rounded share may land above the score (e.g. 6 x 16,67). The composer may accept a
  // small shortfall caused by rounding, but an overshoot is never valid, so distribute those
  // leftover cents instead of producing a total the save validator will reject.
  const spread = share * automatic > pool || Math.abs(share * automatic - pool) > allowedDrift;
  const base = Math.floor(pool / automatic);
  let leftover = pool - base * automatic;
  return entries.map(entry => {
    if (entry.locked) return entry;
    const cents = spread ? base + (leftover > 0 ? 1 : 0) : share;
    if (spread && leftover > 0) leftover--;
    return { ...entry, pointsInput: formatCents(cents, locale) };
  });
}
