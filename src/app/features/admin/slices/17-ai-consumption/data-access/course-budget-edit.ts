import type {
  AdminCourseBudgetSnapshot,
  AdminCourseCreditPool,
} from './admin-course-budget.models';
import { sameUsdAmount } from './decimal-usd';

/** Normalizes an input to NUMERIC(12,4) without floating point or exponent notation. */
export function normalizeCourseBudgetUsd(
  input: unknown,
  rejectAmbiguous = true,
  dotIsDecimal = false,
): string | null {
  if (typeof input !== 'string') return null;
  const match = /^(\d+)(?:([.,])(\d{1,4}))?$/.exec(input.trim());
  if (!match) return null;
  const integer = match[1].replace(/^0+(?=\d)/, '');
  // Three fractional digits after a short nonzero integer look like a thousands separator. A longer
  // integer cannot be a thousands group (1000,500 is no grouping), so it stays unambiguous.
  // Where the dot is the decimal mark (English), only the comma can read as a thousands group.
  const groupMark = !(dotIsDecimal && match[2] === '.');
  if (
    rejectAmbiguous &&
    groupMark &&
    match[3]?.length === 3 &&
    integer.length <= 3 &&
    integer !== '0'
  )
    return null;
  return integer.length <= 8 ? `${integer}.${(match[3] ?? '').padEnd(4, '0')}` : null;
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
    normalizeCourseBudgetUsd(budget.totalUsd, false) !== null &&
    [pool.total, pool.allocated, pool.committedOutsideAllocations, pool.available].every(
      amount =>
        /^-?\d+$/.test(amount?.credits ?? '') && /^-?\d+\.\d{3}$/.test(amount?.exactCredits ?? ''),
    ) &&
    typeof pool.asOf === 'string' &&
    Number.isFinite(Date.parse(pool.asOf)) &&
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
