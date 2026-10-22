import type {
  ConsumptionPeriod,
  CourseBudget,
  DomainsConsumption,
  Granularity,
} from '../../admin/slices/17-ai-consumption/data-access/ai-consumption.models';
import type { DecimalUsd } from '../../admin/slices/17-ai-consumption/data-access/decimal-usd';

/** Physical usage totals; amounts remain exact decimal strings. */
export interface CourseAiUsage {
  calls: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: DecimalUsd;
}

/** Cohort summary, deliberately separate from the ADMIN summary and its financial balances. */
export interface CourseAiSummary extends CourseAiUsage {
  courseCohortId: string;
  period: ConsumptionPeriod;
  includeNonAi: boolean;
  estimated: boolean;
  providers: (CourseAiUsage & { provider: string })[];
}

/** A complete calendar series; current periods may be partial. */
export interface CourseAiTimeseries {
  period: ConsumptionPeriod;
  includeNonAi: boolean;
  estimated: boolean;
  granularity: Granularity;
  timezone: string;
  domain: string | null;
  points: (CourseAiUsage & { periodStart: string; periodEnd: string; isPartial: boolean })[];
}

/** Existing informative allocation; not an incremental top-up or a financial charge. */
export interface CourseStudentBudget {
  studentId: string;
  allocatedUsd: DecimalUsd;
  consumedUsd: DecimalUsd;
  remainingUsd: DecimalUsd;
  minimumUsd: DecimalUsd;
}

/** Only students with an allocation are returned; Courses supplies the complete roster. */
export interface CourseStudentBudgets {
  courseCohortId: string;
  includeNonAi: boolean;
  items: CourseStudentBudget[];
}

/** Budget associated with one cohort, with its informative enforcement marker. */
export interface CourseAiBudget extends CourseBudget {
  courseCohortId: string;
  enforcement: string;
}

/** Immutable snapshot used by reactive cohort queries. */
export interface CourseAiQuery {
  cohortId: string;
  from: string;
  to: string;
  includeNonAi: boolean;
  granularity: Granularity;
}

export type CourseAiDomains = DomainsConsumption;
export type CourseAiRangeError = 'invalidDate' | 'reversedRange' | 'rangeTooLong';

/** Default range uses UTC, matching the backend rather than the browser's timezone. */
export function courseAiDefaultRange(now = new Date()): { from: string; to: string } {
  const to = now.toISOString().slice(0, 10);
  return { from: `${to.slice(0, 7)}-01`, to };
}

/** Validate calendar dates without clamping an invalid range or issuing a request. */
export function courseAiRangeError(from: string, to: string): CourseAiRangeError | null {
  const first = isoDay(from);
  const last = isoDay(to);
  if (first === null || last === null) return 'invalidDate';
  if (first > last) return 'reversedRange';
  return (last - first) / 86_400_000 >= 366 ? 'rangeTooLong' : null;
}

/** Normalize typed money using string operations only; never round through floating point. */
export function courseAiAllocation(value: string): DecimalUsd | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) return null;
  const [integer, decimals = ''] = normalized.split('.');
  return `${integer.replace(/^0+(?=\d)/, '')}.${decimals.padEnd(4, '0')}`;
}

function isoDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  if (year < 2000 || year > 2100) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? date.getTime()
    : null;
}

/** Sum known costs at their reported precision, including sub-cent provider costs. */
export function courseAiCumulativeCosts(costs: readonly string[]): (string | null)[] {
  const scale = Math.max(4, ...costs.map(cost => cost.split('.')[1]?.length ?? 0));
  let total = 0n;
  let known = true;
  return costs.map(cost => {
    if (!/^\d+(?:\.\d+)?$/.test(cost)) known = false;
    if (!known) return null;
    const [integer, fraction = ''] = cost.split('.');
    total += BigInt(integer + fraction.padEnd(scale, '0'));
    const digits = total.toString().padStart(scale + 1, '0');
    return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
  });
}

/** Compare a four-decimal allocation with a minimum that may have provider precision. */
export function courseAiCoversMinimum(amount: string, minimum: string): boolean {
  if (!/^\d+(?:\.\d+)?$/.test(minimum)) return false;
  const scale = Math.max(amount.split('.')[1]?.length ?? 0, minimum.split('.')[1]?.length ?? 0);
  const units = (value: string): bigint => {
    const [integer, fraction = ''] = value.split('.');
    return BigInt(integer + fraction.padEnd(scale, '0'));
  };
  return units(amount) >= units(minimum);
}
