import { TestCard } from '../cards/test-card.model';

import { DryRunResult } from './dry-run.models';

/**
 * One test of a suite, ready to show.
 */
export interface DryRunTestView {
  /** `className#methodName`. */
  readonly name: string;
  /** `PASSED`, `FAILED`, `ERROR` or `SKIPPED`. */
  readonly status: string;
}

/**
 * One suite of a completed dry-run joined with the form and with its tests.
 */
export interface DryRunSuiteView {
  readonly id: string;
  /**
   * Name of the card, or null when the card no longer exists or has no name: the screen labels it,
   * it never shows the suite id (UUID-009).
   */
  readonly name: string | null;
  /** `COMPLETED`, `TIMEOUT`, `OOM` or `ERROR`. */
  readonly status: string;
  readonly earned: number | null;
  readonly max: number | null;
  readonly passedTests: number | null;
  readonly totalTests: number | null;
  readonly tests: readonly DryRunTestView[];
}

/**
 * The trimmed name of a card, or null when it has none.
 * @param name name of the card, if the card exists
 * @returns the name to show, or null
 */
function cardName(name: string | undefined): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  return trimmed;
}

/**
 * Joins the suites of a dry-run with the cards of the form and groups the flat test list by
 * suite. Pure.
 * @param result completed dry-run
 * @param cards cards of the form, looked up by `id` to get the suite name
 * @returns one view per suite, in the order the Sandbox reported them
 */
export function joinSuites(
  result: DryRunResult,
  cards: readonly TestCard[],
): readonly DryRunSuiteView[] {
  const nameById = new Map(cards.map(card => [card.id, card.name]));
  const tests = result.tests ?? [];

  return (result.suites ?? []).map(suite => ({
    id: suite.id,
    name: cardName(nameById.get(suite.id)),
    status: suite.status,
    earned: suite.score?.earned ?? null,
    max: suite.score?.max ?? null,
    passedTests: suite.passedTests ?? null,
    totalTests: suite.totalTests ?? null,
    tests: tests
      .filter(test => test.suite === suite.id)
      .map(test => ({ name: `${test.className}#${test.methodName}`, status: test.status })),
  }));
}
