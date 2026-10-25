import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';

import {
  ADMIN_CREDIT_PAGE_LIMIT,
  AdminCreditCallsQuery,
  AdminCreditHistory,
  AdminCreditHistoryQuery,
  AdminCreditPolicy,
  AdminCreditRange,
  AdminCreditSummary,
  AdminCreditSummaryQuery,
  CreditPhysicalCallPage,
} from './admin-ai-credit.models';
import { AI_CONSUMPTION_API_BASE } from './ai-consumption.service';

/** Query parameters as the service names them (the case converter does not touch the query). */
type QueryParams = Record<string, string | number>;

/** A query of a paged read, with the opaque cursor of the page to read (none for the first one). */
export type WithCursor<Q> = Q & { cursor?: string };

/**
 * The period of a query, only when both days are set: the screen never sends half a range nor an
 * empty string, so the service applies its own default when there is none.
 *
 * @param range days the admin picked.
 * @returns `from` and `to`, or nothing.
 */
export function rangeParams(range: AdminCreditRange): QueryParams {
  return range.from && range.to ? { from: range.from, to: range.to } : {};
}

/**
 * Adds the optional parameters that are set, under their wire name.
 *
 * @param params parameters built so far.
 * @param optional wire name and value of each optional parameter.
 * @returns the parameters with the set ones added.
 */
function withOptional(
  params: QueryParams,
  optional: Record<string, string | undefined>,
): QueryParams {
  const result = { ...params };
  for (const [name, value] of Object.entries(optional)) {
    if (value) {
      result[name] = value;
    }
  }
  return result;
}

/**
 * The ADMIN credit reads of the llm-service (Tema 07): policy, one account, its history and the
 * durable physical attempts. All of them are read-only and audited by the service, so the screen
 * asks for each one only when it shows it. Each request carries `SKIP_ERROR_TOAST`: the screen
 * shows the failure in place. Only the parameters of the contract are sent; an unknown one is a 422.
 */
@Injectable({ providedIn: 'root' })
export class AdminAiCreditsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Conversion policy, formula and rounding.
   *
   * @param enabled whether to read it; false holds the request.
   * @returns the reactive query.
   */
  policyResource(enabled: () => boolean): HttpResourceRef<AdminCreditPolicy | undefined> {
    return this.httpService.resource<AdminCreditPolicy>(() =>
      enabled()
        ? { url: `${AI_CONSUMPTION_API_BASE}/credit-policy`, context: quietContext() }
        : undefined,
    );
  }

  /**
   * Current balance of one account and its physical usage in the period.
   *
   * @param query account and period; undefined holds the request.
   * @returns the reactive query.
   */
  summaryResource(
    query: () => AdminCreditSummaryQuery | undefined,
  ): HttpResourceRef<AdminCreditSummary | undefined> {
    return this.httpService.resource<AdminCreditSummary>(() => {
      const current = query();
      return (
        current && {
          url: `${AI_CONSUMPTION_API_BASE}/credits`,
          params: {
            course_cohort_id: current.courseCohortId,
            student_id: current.studentId,
            ...rangeParams(current),
          },
          context: quietContext(),
        }
      );
    });
  }

  /**
   * One page of one view of the history of an account.
   *
   * @param query account, view, period and cursor; undefined holds the request.
   * @returns the reactive query.
   */
  historyResource(
    query: () => WithCursor<AdminCreditHistoryQuery> | undefined,
  ): HttpResourceRef<AdminCreditHistory | undefined> {
    return this.httpService.resource<AdminCreditHistory>(() => {
      const current = query();
      if (!current) {
        return undefined;
      }
      const params = withOptional(
        {
          course_cohort_id: current.courseCohortId,
          student_id: current.studentId,
          view: current.view,
          limit: ADMIN_CREDIT_PAGE_LIMIT,
          ...rangeParams(current),
        },
        {
          attempt_id: current.attemptId,
          operation_id: current.operationId,
          cursor: current.cursor,
        },
      );
      return { url: `${AI_CONSUMPTION_API_BASE}/credits/history`, params, context: quietContext() };
    });
  }

  /**
   * One page of the durable physical attempts.
   *
   * @param query filters, period and cursor; undefined holds the request.
   * @returns the reactive query.
   */
  callsResource(
    query: () => WithCursor<AdminCreditCallsQuery> | undefined,
  ): HttpResourceRef<CreditPhysicalCallPage | undefined> {
    return this.httpService.resource<CreditPhysicalCallPage>(() => {
      const current = query();
      if (!current) {
        return undefined;
      }
      const params = withOptional(
        { limit: ADMIN_CREDIT_PAGE_LIMIT, ...rangeParams(current) },
        {
          course_cohort_id: current.courseCohortId,
          financial_student_id: current.financialStudentId,
          attributed_user_id: current.attributedUserId,
          domain: current.domain,
          provider: current.provider,
          model: current.model,
          deployment_id: current.deploymentId,
          attempt_id: current.attemptId,
          operation_id: current.operationId,
          cursor: current.cursor,
        },
      );
      return { url: `${AI_CONSUMPTION_API_BASE}/calls`, params, context: quietContext() };
    });
  }
}

/**
 * Context of every credit request: the screen shows the failure, so no global toast.
 *
 * @returns the context.
 */
function quietContext(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}
