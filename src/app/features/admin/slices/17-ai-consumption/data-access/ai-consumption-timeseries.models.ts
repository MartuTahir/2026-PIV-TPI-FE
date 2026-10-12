// TODO(ai-consumption-base): the shared models of the "Consumo de IA" screens belong to the base of
// this slice (prompt 0). Move DecimalUsd, AiCallDomain and ConsumptionProblem there when it lands
// and keep only the timeseries types in this file.

/** Exact decimal amount in USD as llm-service sends it ("16.7500"). Never a JSON number. */
export type DecimalUsd = string;

/** Calendar date in ISO-8601, UTC, as llm-service reads and writes it (`yyyy-MM-dd`). */
export type IsoDate = string;

/** Closed list of AI call domains of llm-service, in the order the contract lists them. */
export const AI_CALL_DOMAINS = [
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

/** A domain of the closed list; `unattributed` groups the calls recorded without one. */
export type AiCallDomain = (typeof AI_CALL_DOMAINS)[number];

/** How the timeseries groups the calls. Weeks are ISO weeks, Monday to Sunday. */
export type TimeseriesGranularity = 'day' | 'week' | 'month';

/** Filters of `GET /api/llm/admin/consumption/timeseries`. */
export interface TimeseriesQuery {
  readonly granularity: TimeseriesGranularity;
  /** `null` asks for the total of every domain. */
  readonly domain: AiCallDomain | null;
  readonly from: IsoDate;
  readonly to: IsoDate;
  readonly includeNonAi: boolean;
}

/** One period of the timeseries. Periods without consumption come with zeros, never as a gap. */
export interface TimeseriesPoint {
  readonly periodStart: IsoDate;
  readonly periodEnd: IsoDate;
  readonly costUsd: DecimalUsd;
  readonly calls: number;
  readonly tokensIn: number;
  readonly tokensOut: number;
  /** The period is still running (current day, week or month). */
  readonly isPartial: boolean;
}

/**
 * Body of the timeseries endpoint, with its keys already in camelCase: `caseConverterInterceptor`
 * converts the response body (`period_start` → `periodStart`), but not the query params.
 */
export interface TimeseriesResponse {
  readonly granularity: TimeseriesGranularity;
  /** Always `UTC`: periods are cut in UTC, not in the browser time zone. */
  readonly timezone: string;
  readonly domain: AiCallDomain | null;
  readonly period: { readonly from: IsoDate; readonly to: IsoDate };
  readonly includeNonAi: boolean;
  /** Every cost is an estimate from the provider tokens and the price table. */
  readonly estimated: boolean;
  readonly points: readonly TimeseriesPoint[];
}

/** RFC 7807 body of an llm-service error, with the extensions it adds, in camelCase. */
export interface ConsumptionProblem {
  readonly status?: number;
  readonly title?: string;
  readonly detail?: string;
  /** Slug of the error: `invalid_parameter`, `dependency_unavailable`, `forbidden`... */
  readonly error?: string;
  /** Wire name of the rejected parameter on a `422 invalid_parameter`. */
  readonly parameter?: string;
  /** Seconds to wait before retrying, on a `503`. */
  readonly retryAfter?: number;
}
