import { GradeScale, toScaleCents } from './grade-scale';

/**
 * The approval mark the preview compares against, on 100. The engine owns the threshold: the front
 * has no approval rule of its own for theoretical challenges (see `AttemptResult`), and 60 is the
 * default the planning uses (the same as the practical plan). The impact preview may send an
 * optional `pass_threshold`; it does not apply to this screen, which keeps this constant.
 */
export const PASSING_GRADE_ON_100 = 60;

/** One question as the preview sees it: its maximum and what it has now, both on 100. */
export interface PreviewQuestion {
  /** Any id that tells the questions apart; the preview never sends it. */
  readonly key: string;
  readonly pointsPossible: number;
  /** Null while nobody graded the question: the total cannot be computed then. */
  readonly pointsObtained: number | null;
}

/** Points the professor typed for some questions, by `key`, on 100. Untouched ones keep theirs. */
export type PreviewEdits = Readonly<Record<string, number>>;

/** Whether the change moved the attempt across the approval mark. */
export type PassingCrossing = 'GAINED' | 'LOST' | null;

/**
 * The total grade before and after the edits, in the scale of the content (10 or 100), with the
 * difference and the approval change. Null where the total cannot be computed.
 */
export interface TotalGradePreview {
  readonly before: number | null;
  readonly after: number | null;
  /** `after` minus `before`, in the scale; null when either one is null. */
  readonly delta: number | null;
  /** `GAINED` when it goes from failing to passing, `LOST` when it goes the other way. */
  readonly passing: PassingCrossing;
}

/** Half up to whole cents of the value, the way the backend rounds (CI-69). Negative values stay signed. */
const toCents = (value: number): number => Math.round(value * 100);

/**
 * The total on 100, in cents: the points obtained over the points possible, times 100, rounded
 * half up and kept between 0 and 100. The points of each question are summed in cents first, so
 * the float drift of `33.33 * 3` never reaches the total.
 * @returns the total in cents of 100, or null when a question has no points or the maximum is 0
 */
const totalCentsOn100 = (
  questions: readonly PreviewQuestion[],
  edits: PreviewEdits,
): number | null => {
  let obtained = 0;
  let possible = 0;
  for (const question of questions) {
    const value = edits[question.key] ?? question.pointsObtained;
    if (value === null || value === undefined) {
      return null;
    }
    obtained += toCents(value);
    possible += toCents(question.pointsPossible);
  }
  if (possible <= 0) {
    return null;
  }
  // obtained / possible is a share; on 100 it is that share times 100, in cents: times 10000.
  const raw = (obtained * 10000) / possible;
  return Math.min(10000, Math.max(0, Math.round(raw)));
};

/**
 * Previews the total grade the professor would get if the edits were applied. It is the same
 * formula as the backend: total = sum(obtained) / sum(possible) * 100, half up to two decimals and
 * kept between 0 and 100, then divided by 10 for a scale of 10. It only reads: no call is made.
 * @param questions the questions with their maximum and their points now, on 100
 * @param edits the points the professor typed, by question key, on 100
 * @param gradeScale the scale the grade is shown in
 * @param passingGrade the approval mark on 100
 * @returns the totals before and after, their difference and the approval change
 */
export const previewTotalGrade = (
  questions: readonly PreviewQuestion[],
  edits: PreviewEdits,
  gradeScale: GradeScale,
  passingGrade: number = PASSING_GRADE_ON_100,
): TotalGradePreview => {
  const beforeOn100 = totalCentsOn100(questions, {});
  const afterOn100 = totalCentsOn100(questions, edits);
  const before = beforeOn100 === null ? null : toScaleCents(beforeOn100 / 100, gradeScale);
  const after = afterOn100 === null ? null : toScaleCents(afterOn100 / 100, gradeScale);
  const passed = (cents: number | null): boolean | null =>
    cents === null ? null : cents >= toCents(passingGrade);
  const wasPassing = passed(beforeOn100);
  const isPassing = passed(afterOn100);
  return {
    before: before === null ? null : before / 100,
    after: after === null ? null : after / 100,
    delta: before === null || after === null ? null : (after - before) / 100,
    passing:
      wasPassing === null || isPassing === null || wasPassing === isPassing
        ? null
        : isPassing
          ? 'GAINED'
          : 'LOST',
  };
};
