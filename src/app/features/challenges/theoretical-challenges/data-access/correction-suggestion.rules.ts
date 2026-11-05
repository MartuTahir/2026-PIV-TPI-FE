import { GradeScale, formatInScale } from './grade-scale';
import { CorrectionSuggestion, CriterionScore, ReviewReason } from './manual-correction.models';

/** D24 (T-R3): one criterion of the breakdown, with its numbers already as text. */
export interface CriterionScoreView {
  readonly key: string;
  readonly name: string;
  /** The weight on 100, e.g. "33,3". */
  readonly weight: string;
  /** The share of the criterion the answer meets, on 100, e.g. "80". */
  readonly score: string;
  readonly justification: string;
}

/**
 * What the professor sees of the Tema 07 suggestion of an answer (HU123):
 * - `none`: the answer was queued before HU91;
 * - `requested`: Tema 07 has not answered yet;
 * - `unavailable`: Tema 07 failed, or the AI could not grade it and there is no usable
 *   suggestion by key terms either;
 * - `noMaterial`: the question has no material to suggest from;
 * - `review`: the AI could not decide, or a value this front does not know;
 * - `rubric`: the AI graded it with the professor's rubric (`APPLIED`);
 * - `terms`: the suggestion comes from the key terms: the AI was not used (`NOT_APPLIED`),
 *   or it failed (`UNAVAILABLE`) and the key terms gave a verdict (`aiFailed`).
 *
 * Points are already on the content's scale, as text.
 */
export type SuggestionView =
  | { readonly kind: 'none' }
  | { readonly kind: 'requested' }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'noMaterial' }
  | { readonly kind: 'review' }
  | {
      readonly kind: 'rubric';
      readonly met: boolean;
      readonly points: string;
      readonly justification: string | null;
      /** D24 (T-R3): one row per weighted criterion; empty for a rubric of one text. */
      readonly criteria: readonly CriterionScoreView[];
    }
  | {
      readonly kind: 'terms';
      readonly correct: boolean;
      readonly points: string;
      readonly matchedTerms: readonly string[];
      readonly missingTerms: readonly string[];
      /** True when the AI failed and this is the fallback by key terms: the professor checks it. */
      readonly aiFailed: boolean;
    };

/** The reasons this front knows: any other one reads as "review it". */
const KNOWN_REASONS: ReadonlySet<string> = new Set<ReviewReason>([
  'FULL_COVERAGE',
  'PARTIAL_COVERAGE',
  'NO_COVERAGE',
  'NO_SUPPORT',
  'SEMANTIC_MATCH',
  'SEMANTIC_MISMATCH',
  'JUDGED_CONFIDENT',
  'JUDGED_LOW_CONFIDENCE',
  'SEMANTIC_UNCERTAIN',
  'RUBRIC_MET',
  'RUBRIC_NOT_MET',
  'REVIEW',
]);

/** Reasons that say the AI could not decide: the professor reviews it. */
const UNDECIDED_REASONS: ReadonlySet<string> = new Set<ReviewReason>([
  'SEMANTIC_UNCERTAIN',
  'REVIEW',
]);

const REVIEW: SuggestionView = { kind: 'review' };

/**
 * Whether the reason leaves the verdict in doubt: one this front does not know, or one
 * that says the AI could not decide.
 * @param reviewReason the reason Tema 07 sent, if any
 * @returns false for no reason or a known, decided one
 */
const isUnclearReason = (reviewReason: string | null): boolean =>
  reviewReason != null && (!KNOWN_REASONS.has(reviewReason) || UNDECIDED_REASONS.has(reviewReason));

/**
 * Translates the suggestion into what the professor sees. It never reads an
 * unknown status, outcome or reason as a verdict: those ask to review it.
 * @param suggestion the suggestion of the answer, if any
 * @param scale the scale the professor reads grades in
 * @param locale the language the points are written in, for the decimal separator
 * @returns the case to show
 */
export const suggestionView = (
  suggestion: CorrectionSuggestion | null | undefined,
  scale: GradeScale,
  locale?: string,
): SuggestionView => {
  if (!suggestion) {
    return { kind: 'none' };
  }
  switch (suggestion.status) {
    case 'REQUESTED':
      return { kind: 'requested' };
    case 'UNAVAILABLE':
      return { kind: 'unavailable' };
    case 'NO_ORIGIN':
      return { kind: 'noMaterial' };
    case 'SUGGESTED':
      return suggestedView(suggestion, scale, locale);
    default:
      return REVIEW;
  }
};

const suggestedView = (
  suggestion: CorrectionSuggestion,
  scale: GradeScale,
  locale?: string,
): SuggestionView => {
  const { aiOutcome, reviewReason, correct, suggestedPoints } = suggestion;
  if (aiOutcome === 'UNAVAILABLE') {
    return termsFallbackView(suggestion, scale, locale);
  }
  if (reviewReason === 'NO_SUPPORT') {
    return { kind: 'noMaterial' };
  }
  if (isUnclearReason(reviewReason)) {
    return REVIEW;
  }
  if (correct == null || suggestedPoints == null) {
    return REVIEW;
  }
  const points = formatInScale(suggestedPoints, scale, locale);
  switch (aiOutcome) {
    case 'APPLIED':
      return {
        kind: 'rubric',
        met: correct,
        points,
        justification: suggestion.justification,
        criteria: (suggestion.criteriaScores ?? []).map(each => criterionScoreView(each, locale)),
      };
    // A suggestion saved before D19 has no outcome: it comes from the terms.
    case 'NOT_APPLIED':
    case null:
      return termsView(suggestion, correct, points, false);
    default:
      return REVIEW;
  }
};

/**
 * When the AI failed, Tema 07 still sends the result by key terms. It is shown only
 * when it gives a clear verdict with points; otherwise the AI simply could not help.
 * @param suggestion the suggestion whose AI outcome is `UNAVAILABLE`
 * @param scale the scale the professor reads grades in
 * @param locale the language the points are written in
 * @returns the suggestion by key terms flagged as a fallback, or `unavailable`
 */
const termsFallbackView = (
  suggestion: CorrectionSuggestion,
  scale: GradeScale,
  locale?: string,
): SuggestionView => {
  const { reviewReason, correct, suggestedPoints } = suggestion;
  if (
    reviewReason === 'NO_SUPPORT' ||
    isUnclearReason(reviewReason) ||
    correct == null ||
    suggestedPoints == null
  ) {
    return { kind: 'unavailable' };
  }
  return termsView(suggestion, correct, formatInScale(suggestedPoints, scale, locale), true);
};

const termsView = (
  suggestion: CorrectionSuggestion,
  correct: boolean,
  points: string,
  aiFailed: boolean,
): SuggestionView => ({
  kind: 'terms',
  correct,
  points,
  matchedTerms: suggestion.matchedTerms ?? [],
  missingTerms: suggestion.missingTerms ?? [],
  aiFailed,
});

/**
 * Writes one criterion of the breakdown as the professor reads it. Nothing is recalculated:
 * the suggested points already are the weighted total (D24).
 * @param criterion the criterion as the service sends it
 * @param locale the language the numbers are written in
 * @returns the criterion with its weight and score on 100, as text
 */
const criterionScoreView = (criterion: CriterionScore, locale?: string): CriterionScoreView => ({
  key: criterion.key,
  name: criterion.name,
  weight: formatOn100(criterion.weight, locale),
  score: formatOn100(criterion.score * 100, locale),
  justification: criterion.justification,
});

/** A number on 100 with up to 2 decimals and no trailing zeros, e.g. "33,3" or "80". */
const formatOn100 = (value: number, locale = 'es-AR'): string =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(value);

/**
 * Whether "Aceptar sugerencia" makes sense: only when the AI graded the answer
 * with the professor's rubric. A suggestion by key terms did not go through the AI,
 * so it is read and graded by hand. The service answers 409 to an answer without a suggestion.
 * @param view what the professor sees of the suggestion
 * @returns true for a suggestion by the rubric
 */
export const canAcceptSuggestion = (view: SuggestionView): boolean => view.kind === 'rubric';

/**
 * Whether the answer seems to carry instructions for a model. It is shown
 * whatever the suggestion says, because it does not change it.
 * @param suggestion the suggestion of the answer, if any
 * @returns true when Tema 07 marked it
 */
export const isSuspectAnswer = (suggestion: CorrectionSuggestion | null | undefined): boolean =>
  suggestion?.suspectAnswer === true;
