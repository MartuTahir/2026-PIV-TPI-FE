import type {
  AdminCourseBudgetSnapshot,
  AdminCourseCreditPool,
} from './admin-course-budget.models';
import { sameUsdAmount } from './decimal-usd';

/** Normalizes an input to NUMERIC(12,4) without floating point or exponent notation. */
export function normalizeCourseBudgetUsd(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const match = /^(\d+)(?:\.(\d{1,4}))?$/.exec(input.trim());
  if (!match) return null;
  const integer = match[1].replace(/^0+(?=\d)/, '');
  return integer.length <= 8 ? `${integer}.${(match[2] ?? '').padEnd(4, '0')}` : null;
}

/** Rejects absent, mixed-cohort or incompatible reads rather than turning them into zero. */
export function courseBudgetReadsMatch(
  course: string,
  budget: AdminCourseBudgetSnapshot | undefined,
  pool: AdminCourseCreditPool | undefined,
): boolean {
  return !!(
    course &&
    budget &&
    pool &&
    budget.courseCohortId === course &&
    pool.courseCohortId === course &&
    Number.isInteger(budget.version) &&
    budget.version >= 0 &&
    budget.version === pool.version &&
    pool.configured === budget.version > 0 &&
    pool.unit === 'CREDITS' &&
    pool.policyVersion === 'CREDITS_V1' &&
    normalizeCourseBudgetUsd(budget.totalUsd) !== null &&
    /^-?\d+$/.test(pool.total?.credits ?? '') &&
    /^-?\d+\.\d{3}$/.test(pool.total?.exactCredits ?? '') &&
    /^-?\d+\.\d{3}$/.test(pool.available?.exactCredits ?? '') &&
    /^\d+$/.test(pool.distributableCredits)
  );
}

/** The budget version detects an observable change even if the total was later restored. */
export function courseBudgetChanged(
  before: Pick<AdminCourseBudgetSnapshot, 'version' | 'totalUsd'>,
  after: Pick<AdminCourseBudgetSnapshot, 'version' | 'totalUsd'>,
): boolean {
  return before.version !== after.version || !sameUsdAmount(before.totalUsd, after.totalUsd);
}
