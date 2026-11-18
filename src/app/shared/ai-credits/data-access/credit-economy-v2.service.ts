import { HttpContext, type HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import type {
  CourseCreditEconomy,
  CreditActivationDiagnosis,
  CreditEconomyMovement,
  CreditFundingPolicy,
  CreditFundingSource,
  StudentCreditPosition,
} from './credit-economy-v2.models';

/** Cohort of a V2 read; the student is only sent for the teacher's view of one student. */
export interface CreditEconomyScope {
  cohortId: string;
}

export interface CreditEconomyStudentScope extends CreditEconomyScope {
  studentId: string;
}

/** One page of the Market pools of a cohort. */
export interface CreditMarketPoolsScope extends CreditEconomyScope {
  offset: number;
  limit: number;
}

/**
 * Read-only client of the credit economy V2 (`/api/llm/v2/credits/courses/{course}`). Identity,
 * tenant, membership and permissions are resolved by the gateway and the service: no user id nor
 * identity header is ever sent. Every read is quiet, because each screen tells its own failure.
 */
@Injectable({ providedIn: 'root' })
export class CreditEconomyV2Service {
  private readonly http = inject(HttpGenericService);

  /** `GET /economy` (`llm.budget.read`): mode, version and cohort finances. */
  economyResource(
    scope: () => CreditEconomyScope | undefined,
  ): HttpResourceRef<CourseCreditEconomy | undefined> {
    return this.cohortRead<CourseCreditEconomy>(scope, '/economy');
  }

  /** `GET /funding/economy` (`llm.funding-origin.read`): the same position for funding admins. */
  fundingEconomyResource(
    scope: () => CreditEconomyScope | undefined,
  ): HttpResourceRef<CourseCreditEconomy | undefined> {
    return this.cohortRead<CourseCreditEconomy>(scope, '/funding/economy');
  }

  /** `GET /funding/sources` (`llm.funding-origin.read`). */
  fundingSourcesResource(
    scope: () => CreditEconomyScope | undefined,
  ): HttpResourceRef<CreditFundingSource[] | undefined> {
    return this.listRead<CreditFundingSource>(scope, '/funding/sources');
  }

  /** `GET /funding/limits` (`llm.funding-origin.read`). */
  fundingLimitsResource(
    scope: () => CreditEconomyScope | undefined,
  ): HttpResourceRef<CreditFundingPolicy[] | undefined> {
    return this.listRead<CreditFundingPolicy>(scope, '/funding/limits');
  }

  /** `GET /funding/requests/me` (`llm.funding.request`): the caller's own funding requests. */
  myFundingRequestsResource(
    scope: () => CreditEconomyScope | undefined,
  ): HttpResourceRef<CreditFundingSource[] | undefined> {
    return this.listRead<CreditFundingSource>(scope, '/funding/requests/me');
  }

  /** `GET /economy/activation` (ADMIN, `llm.budget-admin.write`): MANAGED preconditions. */
  activationResource(
    scope: () => CreditEconomyScope | undefined,
  ): HttpResourceRef<CreditActivationDiagnosis | undefined> {
    return this.http.resource<CreditActivationDiagnosis>(() => {
      const s = scope();
      return s?.cohortId
        ? { url: creditEconomyBase(s.cohortId) + '/economy/activation', context: quiet() }
        : undefined;
    });
  }

  /** `GET /me` (`llm.my-budget.read`): the signed-in student's position, identity from session. */
  myPositionResource(
    scope: () => CreditEconomyScope | undefined,
  ): HttpResourceRef<StudentCreditPosition | undefined> {
    return this.cohortRead<StudentCreditPosition>(scope, '/me');
  }

  /** `GET /me/history` (`llm.my-budget.read`): the last 100 public postings. */
  myHistoryResource(
    scope: () => CreditEconomyScope | undefined,
  ): HttpResourceRef<CreditEconomyMovement[] | undefined> {
    return this.listRead<CreditEconomyMovement>(scope, '/me/history');
  }

  /**
   * `GET /market/pools` (PROPOSED in credit-economy 0.9.0, tpi-llm#506): one page of the Market B8
   * pools of the cohort, for an active teacher (read-only too) or the ADMIN, with `llm.budget.read`.
   * The body is left as sent: `creditMarketPoolDetailOf` checks its shape before anything is
   * shown, so a contract that changes leaves the detail pending instead of breaking the screen.
   */
  marketPoolsResource(scope: () => CreditMarketPoolsScope | undefined): HttpResourceRef<unknown> {
    return this.http.resource<unknown>(() => {
      const s = scope();
      return s?.cohortId
        ? {
            url: creditEconomyBase(s.cohortId) + '/market/pools',
            params: { limit: String(s.limit), offset: String(s.offset) },
            context: quiet(),
          }
        : undefined;
    });
  }

  /** `GET /students/{student}` (teacher scope, `llm.budget.read`). */
  studentPositionResource(
    scope: () => CreditEconomyStudentScope | undefined,
  ): HttpResourceRef<StudentCreditPosition | undefined> {
    return this.http.resource<StudentCreditPosition>(
      () => {
        const s = scope();
        return s?.cohortId && s.studentId
          ? {
              url: creditEconomyBase(s.cohortId) + '/students/' + encodeURIComponent(s.studentId),
              context: quiet(),
            }
          : undefined;
      },
      {
        parse: value => {
          const position = sameCohort(value as StudentCreditPosition, scope()?.cohortId);
          if (position.studentId !== scope()?.studentId)
            throw new Error('Unexpected student in credit position');
          return position;
        },
      },
    );
  }

  private cohortRead<T extends { courseCohortId: string }>(
    scope: () => CreditEconomyScope | undefined,
    suffix: string,
  ): HttpResourceRef<T | undefined> {
    return this.http.resource<T>(
      () => {
        const s = scope();
        return s?.cohortId
          ? { url: creditEconomyBase(s.cohortId) + suffix, context: quiet() }
          : undefined;
      },
      { parse: value => sameCohort(value as T, scope()?.cohortId) },
    );
  }

  private listRead<T>(
    scope: () => CreditEconomyScope | undefined,
    suffix: string,
  ): HttpResourceRef<T[] | undefined> {
    return this.http.resource<T[]>(
      () => {
        const s = scope();
        return s?.cohortId
          ? { url: creditEconomyBase(s.cohortId) + suffix, context: quiet() }
          : undefined;
      },
      {
        parse: value => {
          if (!Array.isArray(value)) throw new Error('Unexpected credit economy list');
          return value as T[];
        },
      },
    );
  }
}

/** Base path of the V2 credit economy of a cohort, relative to `environment.apiUrl`. */
export function creditEconomyBase(cohortId: string): string {
  return '/llm/v2/credits/courses/' + encodeURIComponent(cohortId);
}

/** A stale answer for another cohort must never be shown after a context change. */
function sameCohort<T extends { courseCohortId: string }>(
  value: T,
  cohortId: string | undefined,
): T {
  if (!value || value.courseCohortId !== cohortId)
    throw new Error('Unexpected cohort in credit economy');
  return value;
}

function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}
