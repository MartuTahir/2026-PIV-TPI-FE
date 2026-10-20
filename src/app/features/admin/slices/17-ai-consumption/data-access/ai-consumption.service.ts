import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';

import {
  AiDomain,
  ConsumptionFilters,
  ConsumptionSummary,
  ConsumptionTimeseries,
  CourseBudget,
  CourseBudgetRequest,
  DomainDetail,
  DomainsConsumption,
  normalizeConsumptionFilters,
  ProviderConsumption,
  ProviderFundsRequest,
  ProvidersConsumption,
  TimeseriesQuery,
  USERS_MAX_PAGE_SIZE,
  UsersConsumption,
  UsersQuery,
} from './ai-consumption.models';

/** Base of the admin consumption endpoints of the llm-service (Tema 07), under `/api`. */
export const AI_CONSUMPTION_API_BASE = '/llm/admin/consumption';

/** Base of the course budget endpoints the admin may call. */
export const AI_COURSES_API_BASE = '/llm/admin/courses';

/** Header the service requires on every money mutation that is not idempotent by itself. */
export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

/** Query parameters as the service names them (the case converter does not touch the query). */
type QueryParams = Record<string, string | number | boolean>;

/**
 * Query parameters of the common filters, in snake_case and without the empty ones.
 *
 * @param filters filters of the screen.
 * @returns the parameters to send.
 */
export function toFilterParams(filters: ConsumptionFilters): QueryParams {
  const normalized = normalizeConsumptionFilters(filters);
  const params: QueryParams = { include_non_ai: normalized.includeNonAi };
  if (normalized.from) {
    params['from'] = normalized.from;
  }
  if (normalized.to) {
    params['to'] = normalized.to;
  }
  return params;
}

/**
 * Data access of the AI consumption screens of the Backoffice (Tema 12). The llm-service (Tema 07)
 * owns the data and is only reachable through the API Gateway, under `/api/llm/**`.
 *
 * - Queries are `httpResource`s that follow the signals read in their request function.
 * - Mutations are Observables, fired by the admin.
 * - Every request carries `SKIP_ERROR_TOAST`: the screens show each failure in place, and the
 *   service's problem `type` (`urn:tpi:llm:problem:<slug>`) is unknown to the global interceptor,
 *   which would otherwise raise a second, generic toast.
 * - Bodies travel through the case converter (camelCase here, snake_case on the wire); the query
 *   parameters do not, so they are written in snake_case.
 */
@Injectable({ providedIn: 'root' })
export class AiConsumptionService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Summary of the month that contains `to`.
   *
   * @param filters current filters; undefined holds the request.
   * @returns the reactive query.
   */
  summaryResource(
    filters: () => ConsumptionFilters | undefined,
  ): HttpResourceRef<ConsumptionSummary | undefined> {
    return this.query<ConsumptionSummary>(() => {
      const current = filters();
      return (
        current && { url: `${AI_CONSUMPTION_API_BASE}/summary`, params: toFilterParams(current) }
      );
    });
  }

  /**
   * Providers with usage and their funds.
   *
   * @param includeNonAi whether courses without AI are counted (optional).
   * @returns the reactive query.
   */
  providersResource(
    includeNonAi?: () => boolean,
  ): HttpResourceRef<ProvidersConsumption | undefined> {
    return this.query<ProvidersConsumption>(() => {
      const include = includeNonAi?.();
      const params: QueryParams = {};
      if (include !== undefined) {
        params['include_non_ai'] = include;
      }
      return {
        url: `${AI_CONSUMPTION_API_BASE}/providers`,
        params,
      };
    });
  }

  /**
   * Ranking of domains by cost.
   *
   * @param filters current filters; undefined holds the request.
   * @returns the reactive query.
   */
  domainsResource(
    filters: () => ConsumptionFilters | undefined,
  ): HttpResourceRef<DomainsConsumption | undefined> {
    return this.query<DomainsConsumption>(() => {
      const current = filters();
      return (
        current && { url: `${AI_CONSUMPTION_API_BASE}/domains`, params: toFilterParams(current) }
      );
    });
  }

  /**
   * Detail of one domain.
   *
   * @param domain domain to read; undefined holds the request.
   * @param filters current filters.
   * @returns the reactive query.
   */
  domainDetailResource(
    domain: () => AiDomain | undefined,
    filters: () => ConsumptionFilters,
  ): HttpResourceRef<DomainDetail | undefined> {
    return this.query<DomainDetail>(() => {
      const current = domain();
      return (
        current && {
          url: `${AI_CONSUMPTION_API_BASE}/domains/${encodeURIComponent(current)}`,
          params: toFilterParams(filters()),
        }
      );
    });
  }

  /**
   * Cost per period. The granularity is always sent; the domain only when one is chosen.
   *
   * @param query current query; undefined holds the request.
   * @returns the reactive query.
   */
  timeseriesResource(
    query: () => TimeseriesQuery | undefined,
  ): HttpResourceRef<ConsumptionTimeseries | undefined> {
    return this.query<ConsumptionTimeseries>(() => {
      const current = query();
      if (!current) {
        return undefined;
      }
      const params: QueryParams = { ...toFilterParams(current), granularity: current.granularity };
      if (current.domain) {
        params['domain'] = current.domain;
      }
      return { url: `${AI_CONSUMPTION_API_BASE}/timeseries`, params };
    });
  }

  /**
   * Consumption per user and course [3.7.0, not merged yet]. It takes no date range.
   *
   * @param query current query; undefined holds the request.
   * @returns the reactive query.
   */
  usersResource(
    query: () => UsersQuery | undefined,
  ): HttpResourceRef<UsersConsumption | undefined> {
    return this.query<UsersConsumption>(() => {
      const current = query();
      if (!current) {
        return undefined;
      }
      const params: QueryParams = {
        role: current.role,
        include_non_ai: current.includeNonAi,
        page: current.page,
        size: Math.min(current.size, USERS_MAX_PAGE_SIZE),
      };
      if (current.courseCohortId) {
        params['course_cohort_id'] = current.courseCohortId;
      }
      return { url: `${AI_CONSUMPTION_API_BASE}/users`, params };
    });
  }

  /**
   * Declares the total funded to a provider (a total, not an increment).
   *
   * @param providerKey provider to update.
   * @param body amount and reason.
   * @param idempotencyKey key of this submission (see `IdempotencyKeyTracker`).
   * @returns the provider as it stands after the update.
   */
  updateProviderFunds(
    providerKey: string,
    body: ProviderFundsRequest,
    idempotencyKey: string,
  ): Observable<ProviderConsumption> {
    return this.httpService.put<ProviderConsumption, ProviderFundsRequest>(
      `${AI_CONSUMPTION_API_BASE}/providers/${encodeURIComponent(providerKey)}/funds`,
      body,
      { headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey }, context: quietContext() },
    );
  }

  /**
   * Sets the total of a course [3.7.0, not merged yet]. The total is versioned.
   *
   * @param courseCohortId course to update.
   * @param body total and reason.
   * @returns the budget of the course after the update.
   */
  setCourseBudget(courseCohortId: string, body: CourseBudgetRequest): Observable<CourseBudget> {
    return this.httpService.put<CourseBudget, CourseBudgetRequest>(
      `${AI_COURSES_API_BASE}/${encodeURIComponent(courseCohortId)}/ai-budget`,
      body,
      { context: quietContext() },
    );
  }

  private query<T>(
    request: () => { url: string; params: QueryParams } | undefined,
  ): HttpResourceRef<T | undefined> {
    return this.httpService.resource<T>(() => {
      const current = request();
      return current && { ...current, context: quietContext() };
    });
  }
}

/**
 * Context of every consumption request: the screen shows the failure, so no global toast.
 *
 * @returns the context.
 */
function quietContext(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}
