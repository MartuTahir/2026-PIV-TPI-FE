import { Injectable, inject } from '@angular/core';
import { Observable, catchError, shareReplay, tap, throwError } from 'rxjs';

import { HttpGenericService } from '../http/http-generic.service';
import { LoggerService } from '../logger/logger.service';
import { CohortMembership } from './cohort-membership.model';

/**
 * Resolves and caches the authenticated user's membership for a Course
 * Cohort. Only one Course Cohort is kept cached at a time: activating a
 * different cohort drops the previous entry, so a stale role or permission
 * is never reused when the user comes back to it later.
 */
@Injectable({ providedIn: 'root' })
export class CohortMembershipService {
  private readonly httpService = inject(HttpGenericService);
  private readonly logger = inject(LoggerService);

  private readonly cache = new Map<string, Observable<CohortMembership>>();
  private activeCohortId: string | null = null;

  /**
   * Resolves the membership for a Course Cohort, reusing the in-flight or
   * last resolved request when called again for the same cohort id.
   */
  getMembership(cohortId: string): Observable<CohortMembership> {
    if (this.activeCohortId !== null && this.activeCohortId !== cohortId) {
      this.cache.delete(this.activeCohortId);
    }
    this.activeCohortId = cohortId;

    const cached = this.cache.get(cohortId);
    if (cached) {
      return cached;
    }

    const request$ = this.httpService
      .get<CohortMembership>(`/course/course-cohorts/${cohortId}/membership`)
      .pipe(
        tap(membership => this.logger.debug('Resolved cohort membership', membership)),
        catchError((error: unknown) => {
          this.cache.delete(cohortId);
          return throwError(() => error);
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    this.cache.set(cohortId, request$);
    return request$;
  }

  /**
   * Clears every cached membership, including the active cohort. Called on
   * logout so a new session never reuses another user's permissions.
   */
  clearAll(): void {
    this.cache.clear();
    this.activeCohortId = null;
  }
}
