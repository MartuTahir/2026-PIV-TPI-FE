import { METHODS_CARD_TYPE_ID, TestCard } from '../cards/test-card.model';

/** Sandbox cap on methods across all suites (`GradingYamlParser`). */
export const MAX_TOTAL_METHODS = 500;

/** Sandbox cap on classes across all suites (`GradingYamlParser`). */
export const MAX_TOTAL_CLASSES = 500;

/**
 * Most tests a configuration can have. The points are relative weights now, so nothing implies the
 * cap any more: this is the single source for the add buttons, the bulk adds, the split and the
 * `tooManyTests` limit error.
 */
export const MAX_TESTS = 100;

/** Counters shown in the header of the tests section. */
export interface GradingTotals {
  readonly tests: number;
  readonly methods: number;
  readonly classes: number;
  /** Sum of the weights of the cards (not a percentage: the Sandbox normalizes it to 100). */
  readonly points: number;
}

/** Total caps that the cards exceed. */
export type TotalsLimitError = 'tooManyMethods' | 'tooManyClasses' | 'tooManyTests';

/**
 * Gives every card the same weight, 100 divided by the count rounded to 2 decimals (33.33 for 3).
 * The weights are equal, so the cards are worth exactly the same, and each one shows the same number
 * as its effective percentage. The smallest weight is 1, at {@link MAX_TESTS} cards.
 * @param n number of cards
 * @returns the weight of each card in order, or `null` when `n` is 0 or above {@link MAX_TESTS}
 */
export function splitEvenly(n: number): number[] | null {
  if (!Number.isInteger(n) || n < 1 || n > MAX_TESTS) {
    return null;
  }

  const weight = Math.round(10000 / n) / 100;
  return Array.from({ length: n }, () => weight);
}

/**
 * What a card will be worth once the Sandbox normalizes the weights to 100.
 * @param weight weight of the card
 * @param total sum of the weights of all the cards
 * @returns `weight / total * 100` rounded to 2 decimals, or `null` without a weight or a positive total
 */
export function effectivePercentage(weight: number | null, total: number): number | null {
  if (weight === null || !Number.isFinite(weight) || !Number.isFinite(total) || total <= 0) {
    return null;
  }

  return Math.round((weight / total) * 10000) / 100;
}

/**
 * Methods selected across the cards; whole-class cards compile without methods, so they count none.
 * @param cards test cards
 * @returns the number of selected methods
 */
export function methodsCount(cards: readonly TestCard[]): number {
  return cards
    .filter(card => card.typeId === METHODS_CARD_TYPE_ID)
    .reduce((sum, card) => sum + card.methods.length, 0);
}

/**
 * Counters of the tests section: cards, methods, classes and the sum of weights (a null weight counts 0).
 * @param cards test cards
 * @returns the totals
 */
export function computeTotals(cards: readonly TestCard[]): GradingTotals {
  const rawPoints = cards.reduce((sum, card) => {
    const p = card.points;
    return sum + (typeof p === 'number' && Number.isFinite(p) ? p : 0);
  }, 0);
  return {
    tests: cards.length,
    methods: methodsCount(cards),
    classes: cards.filter(card => card.className !== '').length,
    // Rounded once here so every consumer (header, percentages) gets a clean number instead of an
    // accumulated float artifact (e.g. 0.1 + 0.2 lands on 0.30000000000000004).
    points: Math.round(rawPoints * 100) / 100,
  };
}

/**
 * Total caps of the Sandbox the cards exceed.
 * @param totals counters of the tests section
 * @returns the exceeded caps, empty when all fit
 */
export function totalsLimitErrors(totals: GradingTotals): TotalsLimitError[] {
  const errors: TotalsLimitError[] = [];

  if (totals.methods > MAX_TOTAL_METHODS) {
    errors.push('tooManyMethods');
  }
  if (totals.classes > MAX_TOTAL_CLASSES) {
    errors.push('tooManyClasses');
  }
  if (totals.tests > MAX_TESTS) {
    errors.push('tooManyTests');
  }

  return errors;
}
