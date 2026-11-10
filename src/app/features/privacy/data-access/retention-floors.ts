import type { Floor, Term } from './privacy.models';
import { dataKeyCategory, isImmediate } from './data-keys';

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

export type JustificationReason = 'C_BELOW_RECOMMENDED' | 'LONGER_THAN_PUBLISHED';

export interface DraftRequirements {
  /** The terms the person changed: the only ones sent, the others keep their value. */
  readonly changed: readonly Term[];
  /** Refusals caused by a change; a violation the template already had is not the person's. */
  readonly blocking: readonly TermValidation[];
  /** Why the back end will ask for a justification, if it will. */
  readonly justification: JustificationReason | null;
}

/** Compares a draft with what is in force: what changed, what blocks it and what it needs. */
export function draftRequirements(
  draft: readonly Term[],
  current: readonly Term[],
  floors: readonly Floor[],
): DraftRequirements {
  const before = new Map(current.map(term => [term.dataKey, term.termDays ?? null]));
  const changed = draft.filter(
    term =>
      !isImmediate(term) &&
      term.termDays !== null &&
      term.termDays !== undefined &&
      (before.get(term.dataKey) ?? null) !== term.termDays,
  );
  const keys = new Set(changed.map(term => term.dataKey));
  const blocking = validateTerms(changed, floors).filter(issue => issue.blocking);
  const byCategory = new Map(floors.map(floor => [String(floor.category), floor]));
  let justification: JustificationReason | null = null;
  for (const term of changed) {
    const days = term.termDays ?? 0;
    const recommended = byCategory.get(dataKeyCategory(term))?.recommendedDays;
    const published = before.get(term.dataKey);
    if (dataKeyCategory(term) === 'C' && recommended != null && days < recommended) {
      justification = 'C_BELOW_RECOMMENDED';
      break;
    }
    if (published != null && days > published && keys.has(term.dataKey)) {
      justification = 'LONGER_THAN_PUBLISHED';
    }
  }
  return { changed, blocking, justification };
}
