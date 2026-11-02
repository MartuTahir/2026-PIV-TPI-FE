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
 * Splits {@link TARGET_POINTS} across `n` cards as evenly as a cent allows: the division is done
 * in hundredths (e.g. 100 / 3 is 33.34/33.33/33.33, not 34/33/33), so the cards are worth the same
 * up to a cent and the sum is still exactly {@link TARGET_POINTS}. The first cards get the leftover
 * cent each, same rule as before, just at cent precision instead of whole points.
 * @param n number of cards
 * @returns the points of each card in order, or `null` when `n` is 0 or above {@link MAX_SPLIT_CARDS}
 */
export function splitEvenly(n: number): number[] | null {
  if (!Number.isInteger(n) || n < 1 || n > MAX_SPLIT_CARDS) {
    return null;
  }

  const totalCents = Math.round(TARGET_POINTS * 100);
  const baseCents = Math.floor(totalCents / n);
  const remainderCents = totalCents - baseCents * n;

  return Array.from(
    { length: n },
    (_, index) => (index < remainderCents ? baseCents + 1 : baseCents) / 100,
  );
}

/**
 * Compares the points total with {@link TARGET_POINTS}.
 * @param points sum of the card points
 * @returns whether it is complete, missing points or over, and by how much
 */
export function totalsStatus(points: number): TotalsStatus {
  const safePoints = Number.isFinite(points) ? points : 0;
  // Rounded: raw float subtraction (100 - 93.33 === 6.670000000000002) would both fail the exact
  // === check on an actually-complete sum and show a noisy decimal tail in the "faltan N" message.
  const diff = Math.round((TARGET_POINTS - safePoints) * 100) / 100;
  if (diff === 0) {
    return { kind: 'complete', amount: 0 };
  }

  return diff > 0 ? { kind: 'missing', amount: diff } : { kind: 'over', amount: -diff };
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
  const rawPoints = cards.reduce((sum, card) => {
    const p = card.points;
    return sum + (typeof p === 'number' && Number.isFinite(p) ? p : 0);
  }, 0);
  return {
    tests: cards.length,
    methods: methodsCount(cards),
    classes: cards.filter(card => card.className !== '').length,
    // Rounded once here so every consumer (header, "faltan N", the 100% check) gets a clean number
    // instead of an accumulated float artifact (e.g. 33.33 + 66.67 can land on 99.99999999999999).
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

  return errors;
}
