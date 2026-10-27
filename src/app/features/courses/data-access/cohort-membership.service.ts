import { Injectable, effect, inject } from '@angular/core';
import { Observable, catchError, shareReplay, tap, throwError } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { skipErrorToast } from '../../../core/http';
import { LoggerService } from '../../../core/logger/logger.service';
import { CohortMembership } from './cohort-membership.model';

/**
 * Resolves and caches the authenticated user's membership for a Course
 * Cohort. Only one Course Cohort is kept cached at a time: activating a
 * different cohort drops the previous entry, so a stale role or permission
 * is never reused when the user comes back to it later. The cache is also
 * cleared reactively whenever the session ends, by observing
 * {@link AuthService} rather than requiring it to call back into this
 * service, so a following session never reuses another user's permissions.
 */
@Injectable({ providedIn: 'root' })
export class CohortMembershipService {
  private readonly httpService = inject(HttpGenericService);
  private readonly logger = inject(LoggerService);
  private readonly authService = inject(AuthService);

  private readonly cache = new Map<string, Observable<CohortMembership>>();
  private activeCohortId: string | null = null;

  constructor() {
    effect(() => {
      if (!this.authService.isAuthenticated()) {
        this.clearAll();
      }
    });
  }

  /**
   * Resolves the membership for a Course Cohort, reusing the in-flight or
   * last resolved request when called again for the same cohort id.
   * The request is quiet unless `options` say otherwise. `options` apply only to the
   * request this call starts; a cached or in-flight one is reused as it is.
   */
  getMembership(cohortId: string, options?: RequestOptions): Observable<CohortMembership> {
    if (this.activeCohortId !== null && this.activeCohortId !== cohortId) {
      this.cache.delete(this.activeCohortId);
    }
    this.activeCohortId = cohortId;

    const cached = this.cache.get(cohortId);
    if (cached) {
      return cached;
    }

    // The guards answer a 403 or 404 with the access-denied page, which explains it; any other
    // failure is logged and the cohort layout loads the course and shows its own state.
    const request$ = this.httpService
      .get<CohortMembership>(
        `/course/course-cohorts/${cohortId}/membership`,
        options ?? { context: skipErrorToast() },
      )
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
   * Clears every cached membership, including the active cohort.
   */
  clearAll(): void {
    this.cache.clear();
    this.activeCohortId = null;
  }
}
