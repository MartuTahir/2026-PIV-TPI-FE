import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  AssignModeratorRequest,
  CohortModerator,
  RevokeModeratorRequest,
} from './community.models';

const moderatorsPath = (cohortId: string): string => `/community/cohorts/${cohortId}/moderators`;

/** The page shows the failure inline, so the global error toast would duplicate it. */
const INLINE_FAILURE = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };

/** Moderator assignments of a cohort: list, assign and revoke. */
@Injectable({ providedIn: 'root' })
export class CohortModeratorsService {
  private readonly http = inject(HttpGenericService);

  /** Assignments of the cohort, newest first. */
  list(cohortId: string): Observable<CohortModerator[]> {
    return this.http.get<CohortModerator[]>(moderatorsPath(cohortId), INLINE_FAILURE);
  }

  /** Makes a student of the cohort a moderator. */
  assign(cohortId: string, body: AssignModeratorRequest): Observable<CohortModerator> {
    return this.http.post<CohortModerator>(moderatorsPath(cohortId), body, INLINE_FAILURE);
  }

  /**
   * Ends the active assignment of a student with a mandatory revocation reason.
   */
  revoke(cohortId: string, studentUserId: string, body: RevokeModeratorRequest): Observable<void> {
    return this.http.deleteWithBody<void, RevokeModeratorRequest>(
      `${moderatorsPath(cohortId)}/${studentUserId}`,
      body,
      INLINE_FAILURE,
    );
  }
}
