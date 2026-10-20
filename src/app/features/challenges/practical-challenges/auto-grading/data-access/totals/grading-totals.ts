import { METHODS_CARD_TYPE_ID, TestCard } from '../cards/test-card.model';

/** Points every grading configuration must add up to (HU-8.3-T1). */
export const TARGET_POINTS = 100;

/** Sandbox cap on methods across all suites (`GradingYamlParser`). */
export const MAX_TOTAL_METHODS = 500;

/** Sandbox cap on classes across all suites (`GradingYamlParser`). */
export const MAX_TOTAL_CLASSES = 500;

/** Most cards the points can be split across: each one is worth at least 1 point. */
export const MAX_SPLIT_CARDS = 100;

/** Counters shown in the header of the tests section. */
export interface GradingTotals {
  readonly tests: number;
  readonly methods: number;
  readonly classes: number;
  readonly points: number;
}

/** How the points total compares with {@link TARGET_POINTS}. */
export interface TotalsStatus {
  readonly kind: 'complete' | 'missing' | 'over';
  readonly amount: number;
}

/** Total caps of the Sandbox that the cards exceed. */
export type TotalsLimitError = 'tooManyMethods' | 'tooManyClasses';

/**
 * Splits {@link TARGET_POINTS} across `n` cards; the first cards get the remainder, one point each.
 * @param n number of cards
 * @returns the points of each card in order, or `null` when `n` is 0 or above {@link MAX_SPLIT_CARDS}
 */
export function splitEvenly(n: number): number[] | null {
  if (!Number.isInteger(n) || n < 1 || n > MAX_SPLIT_CARDS) {
    return null;
  }

  const base = Math.floor(TARGET_POINTS / n);
  const remainder = TARGET_POINTS - base * n;

  return Array.from({ length: n }, (_, index) => (index < remainder ? base + 1 : base));
}

/**
 * Compares the points total with {@link TARGET_POINTS}.
 * @param points sum of the card points
 * @returns whether it is complete, missing points or over, and by how much
 */
export function totalsStatus(points: number): TotalsStatus {
  const safePoints = Number.isFinite(points) ? points : 0;
  if (safePoints === TARGET_POINTS) {
    return { kind: 'complete', amount: 0 };
  }

  return safePoints < TARGET_POINTS
    ? { kind: 'missing', amount: TARGET_POINTS - safePoints }
    : { kind: 'over', amount: safePoints - TARGET_POINTS };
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
 * Counters of the tests section: cards, methods, classes and points (a null point counts 0).
 * @param cards test cards
 * @returns the totals
 */
export function computeTotals(cards: readonly TestCard[]): GradingTotals {
  return {
    tests: cards.length,
    methods: methodsCount(cards),
    classes: cards.filter(card => card.className !== '').length,
    points: cards.reduce((sum, card) => {
      const p = card.points;
      return sum + (typeof p === 'number' && Number.isFinite(p) ? p : 0);
    }, 0),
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

  return errors;
}
