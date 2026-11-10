import type { Floor, Term } from './privacy.models';
import { dataKeyCategory } from './data-keys';

export type TermIssue = 'BELOW_FLOOR' | 'ZERO_NOT_ALLOWED' | 'BELOW_RECOMMENDED';

export interface TermValidation {
  readonly dataKey: string;
  readonly issue: TermIssue;
  /** `BELOW_FLOOR` and `ZERO_NOT_ALLOWED` block the save; `BELOW_RECOMMENDED` only warns. */
  readonly blocking: boolean;
}

/**
 * Mirrors the back-end floors (the back decides; this only tells the editor early): B and D are
 * never 0 and C does not go under its minimum (2 years by default). A may only be shortened, so
 * it is never reported.
 */
export function validateTerms(terms: readonly Term[], floors: readonly Floor[]): TermValidation[] {
  const byCategory = new Map(floors.map(floor => [String(floor.category), floor]));
  const issues: TermValidation[] = [];
  for (const term of terms) {
    const category = dataKeyCategory(term);
    const days = term.termDays;
    if (days === null || days === undefined || category === 'A') continue;
    if ((category === 'B' || category === 'D') && days === 0) {
      issues.push({ dataKey: term.dataKey, issue: 'ZERO_NOT_ALLOWED', blocking: true });
      continue;
    }
    const floor = byCategory.get(category);
    if (floor?.minDays != null && days < floor.minDays) {
      issues.push({ dataKey: term.dataKey, issue: 'BELOW_FLOOR', blocking: true });
    } else if (floor?.recommendedDays != null && days < floor.recommendedDays) {
      issues.push({ dataKey: term.dataKey, issue: 'BELOW_RECOMMENDED', blocking: false });
    }
  }
  return issues;
}
