import { DecimalUsd } from './decimal-usd';

/**
 * Models of the AI consumption screens (Backoffice, Tema 12), as the llm-service (Tema 07) answers
 * them under `/api/llm/admin/**`. The contract is the OpenAPI `llm-service.openapi.yaml`: 3.6.0 for
 * summary, providers, domains and timeseries; 3.7.0 (not merged yet) for users and course budget.
 *
 * The wire is snake_case; `caseConverterInterceptor` turns the keys of every body into camelCase,
 * so these models are camelCase. Values are not converted: domain names, enums and dates arrive as
 * the service sends them. Amounts are always `DecimalUsd` strings and percentages are strings too.
 */

/** A percentage as the service sends it, with two decimals (`"25.00"`). */
export type PercentString = string;

/** Domains the service measures (closed list). `unattributed` groups calls without a domain. */
export const AI_DOMAINS = [
  'tutor',
  'agent',
  'personalized_challenge',
  'evaluator',
  'rag',
  'moderation',
  'generator',
  'open_answer_grader',
  'platform',
  'unattributed',
] as const;

/** One of the domains the service measures. */
export type AiDomain = (typeof AI_DOMAINS)[number];

/**
 * Whether a value is one of the domains the service measures.
 *
 * @param value value to check, for example a route parameter.
 * @returns true when it belongs to the closed list.
 */
export function isAiDomain(value: unknown): value is AiDomain {
  return typeof value === 'string' && (AI_DOMAINS as readonly string[]).includes(value);
}

/** Size of the periods of the timeseries. A week is ISO (Monday to Sunday); everything is UTC. */
export type Granularity = 'day' | 'week' | 'month';

/** Role whose consumption the users screen lists. */
export type ConsumptionRole = 'PROFESSOR' | 'STUDENT';

/** Filters most consumption queries share. */
export interface ConsumptionFilters {
  /** First day of the range (`YYYY-MM-DD`, UTC, inclusive); the service defaults to day 1 of the month. */
  from?: string;
  /** Last day of the range (`YYYY-MM-DD`, UTC, inclusive); the service defaults to today. */
  to?: string;
  /** Whether courses without AI are counted; false by default. */
  includeNonAi: boolean;
}

/**
 * Normalizes consumption filters ensuring `from <= to`. If `from > to`, `to` is clamped to `from`.
 *
 * @param filters raw consumption filters.
 * @returns normalized consumption filters.
 */
export function normalizeConsumptionFilters(filters: ConsumptionFilters): ConsumptionFilters {
  const { from, to, includeNonAi } = filters;
  const validTo = from && to && from > to ? from : to;
  return {
    from,
    to: validTo,
    includeNonAi,
  };
}

/** Range the service measured. */
export interface ConsumptionPeriod {
  from: string;
  to: string;
}

/** Month the summary measures: the one that contains `to`. */
export interface MonthConsumption {
  /** Month as `YYYY-MM`. */
  month: string;
  costUsd: DecimalUsd;
  calls: number;
  tokensIn: number;
  tokensOut: number;
  ceilingUsd: DecimalUsd;
  ceilingUsedPct: PercentString;
  /** Linear projection of the cost at the end of the month. */
  projectedCloseUsd: DecimalUsd;
  /** True while the month has not ended. */
  isPartial: boolean;
}

/** Money of the providers with usage, added up. */
export interface FundsBalance {
  fundedUsd: DecimalUsd;
  consumedUsd: DecimalUsd;
  remainingUsd: DecimalUsd;
}

/** `GET /api/llm/admin/consumption/summary` [3.6.0]. */
export interface ConsumptionSummary {
  period: ConsumptionPeriod;
  includeNonAi: boolean;
  month: MonthConsumption;
  balance: FundsBalance;
  estimated: boolean;
}

/** Whether the balance of a provider is the one the admin declared or one read from the provider. */
export type LiveStatus = 'DECLARED_ONLY' | 'LIVE';

/** Balance read from the provider; only present when `liveStatus` is `LIVE` (never today). */
export interface LiveCredit {
  remainingUsd: DecimalUsd;
  checkedAt: string;
}

/** Last time the admin declared the funds of a provider. */
export interface FundsUpdate {
  /** UUID of the admin; names come from Identity, not from this service. */
  by: string;
  at: string;
}

/** One provider with usage. */
export interface ProviderConsumption extends FundsBalance {
  providerKey: string;
  displayName: string;
  liveStatus: LiveStatus;
  liveCredit: LiveCredit | null;
  lastFundsUpdate: FundsUpdate | null;
}

/** `GET /api/llm/admin/consumption/providers` [3.6.0]. Providers without usage are left out. */
export interface ProvidersConsumption {
  estimated: boolean;
  items: ProviderConsumption[];
}

/** Body of `PUT /api/llm/admin/consumption/providers/{provider_key}/funds` [3.6.0]. */
export interface ProviderFundsRequest {
  /** Total funded so far, not an increment. */
  amountUsd: DecimalUsd;
  /** Mandatory, up to 500 characters. */
  reason: string;
}

/** Consumption of one domain in the period. */
export interface DomainConsumption {
  domain: AiDomain;
  calls: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: DecimalUsd;
  avgCostPerCallUsd: DecimalUsd;
  errors: number;
  errorRatePct: PercentString;
}

/** `GET /api/llm/admin/consumption/domains` [3.6.0]. Items come sorted by cost, highest first. */
export interface DomainsConsumption {
  period: ConsumptionPeriod;
  includeNonAi: boolean;
  estimated: boolean;
  items: DomainConsumption[];
}

/**
 * The ranking with every domain of the closed list: the service only sends the domains with calls,
 * so the missing ones are added in zero, after the ones that came and in the order of the list.
 *
 * @param items domains as the service sent them, sorted by cost.
 * @returns the same items followed by the domains without usage.
 */
export function withAllDomains(items: readonly DomainConsumption[]): DomainConsumption[] {
  const present = new Set(items.map(item => item.domain));
  const missing = AI_DOMAINS.filter(domain => !present.has(domain)).map(domain => ({
    domain,
    calls: 0,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: '0.0000',
    avgCostPerCallUsd: '0.0000',
    errors: 0,
    errorRatePct: '0.00',
  }));
  return [...items, ...missing];
}

/** Latency of the calls of a domain, in milliseconds. */
export interface LatencyMs {
  p50: number;
  p95: number;
}

/** Consumption of one model inside a domain. */
export interface ModelConsumption {
  providerKey: string;
  model: string;
  calls: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: DecimalUsd;
  errors: number;
}

/** `GET /api/llm/admin/consumption/domains/{domain}` [3.6.0]. */
export interface DomainDetail extends DomainConsumption {
  period: ConsumptionPeriod;
  includeNonAi: boolean;
  estimated: boolean;
  latencyMs: LatencyMs;
  models: ModelConsumption[];
}

/** Query of the timeseries. */
export interface TimeseriesQuery extends ConsumptionFilters {
  /** Mandatory: the service answers 422 without it. */
  granularity: Granularity;
  /** One domain, or every domain when it is left out. */
  domain?: AiDomain;
}

/** One period of the timeseries. Periods without usage come too, in zero. */
export interface TimeseriesPoint {
  periodStart: string;
  periodEnd: string;
  costUsd: DecimalUsd;
  calls: number;
  tokensIn: number;
  tokensOut: number;
  /** True for the period in progress. */
  isPartial: boolean;
}

/** `GET /api/llm/admin/consumption/timeseries` [3.6.0]. The range is at most 12 months. */
export interface ConsumptionTimeseries {
  granularity: Granularity;
  /** Always `UTC`. */
  timezone: string;
  /** Domain filtered, or null for every domain. */
  domain: AiDomain | null;
  period: ConsumptionPeriod;
  includeNonAi: boolean;
  estimated: boolean;
  points: TimeseriesPoint[];
}

/** Query of the users screen. It does not take `from` nor `to`. */
export interface UsersQuery {
  role: ConsumptionRole;
  courseCohortId?: string;
  includeNonAi: boolean;
  page: number;
  /** At most `USERS_MAX_PAGE_SIZE`. */
  size: number;
}

/** Highest page size the users endpoint accepts. */
export const USERS_MAX_PAGE_SIZE = 100;

/** One user in one course. Professors bring allocated and remaining in `0.0000`. */
export interface UserConsumption {
  userId: string;
  courseCohortId: string;
  allocatedUsd: DecimalUsd;
  consumedUsd: DecimalUsd;
  remainingUsd: DecimalUsd;
  calls: number;
  tokens: number;
}

/** Money of a course that the admin sets and the professor shares out. */
export interface CoursePool {
  courseCohortId: string;
  totalUsd: DecimalUsd;
  allocatedUsd: DecimalUsd;
  availableUsd: DecimalUsd;
}

/**
 * Pagination of the users screen, as llm-service answers it (`total_items`, not `total_elements`:
 * reading the latter left the pager without a total).
 */
export interface UsersPage {
  number: number;
  size: number;
  totalItems: number;
  /** The usual Spring shape, read only as a fallback when an environment still sends it. */
  totalElements?: number;
  totalPages: number;
}

/**
 * Rows across every page. Prefers `totalItems` (the contract) and falls back to `totalElements`, so
 * an environment that sends the other shape still gets a total instead of `NaN`.
 *
 * @param page pagination of the answer.
 * @returns the total, or 0 when neither field came.
 */
export function totalItemsOf(page: UsersPage): number {
  return page.totalItems ?? page.totalElements ?? 0;
}

/** `GET /api/llm/admin/consumption/users` [3.7.0, not merged yet]. */
export interface UsersConsumption {
  role: ConsumptionRole;
  includeNonAi: boolean;
  estimated: boolean;
  items: UserConsumption[];
  coursePools: CoursePool[];
  page: UsersPage;
}

/** Body of `PUT /api/llm/admin/courses/{course_cohort_id}/ai-budget` [3.7.0, not merged yet]. */
export interface CourseBudgetRequest {
  totalUsd: DecimalUsd;
  /** Mandatory. */
  reason: string;
}

/** Budget of a course after the admin sets its total. The total is versioned. */
export interface CourseBudget {
  totalUsd: DecimalUsd;
  allocatedUsd: DecimalUsd;
  availableUsd: DecimalUsd;
  consumedUsd: DecimalUsd;
  version: number;
}
