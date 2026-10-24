import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router, UrlTree } from '@angular/router';

import { Observable, catchError, map, of } from 'rxjs';

import { LoggerService } from '../../../core/logger/logger.service';
import { ApiError } from '../../../core/models/problem-details.model';
import { CommunityService } from './community.service';
import { CommunityStore } from './community.store';

/**
 * Loads the caller's view of a cohort community (role, permissions, community info and forums)
 * into `CommunityStore`. The access guard runs it on every entry and the screens run it again to
 * retry a failed load without restarting the application.
 */
@Injectable({ providedIn: 'root' })
export class CommunityContextLoader {
  private readonly communityService = inject(CommunityService);
  private readonly store = inject(CommunityStore);
  private readonly router = inject(Router);
  private readonly logger = inject(LoggerService);

  /**
   * Resolves the cohort context and publishes `loading` / `error` through the store.
   *
   * @param cohortId Cohort whose community is loaded.
   * @param requestedForumId Forum to select once the forums arrive, if any.
   * @returns `true` when the screen may render (a transport failure is kept in the store as an
   * error so the screen can offer a retry), or the access-denied `UrlTree` on HTTP 403.
   */
  load(cohortId: string, requestedForumId?: string | null): Observable<true | UrlTree> {
    if (this.store.currentCohortId() !== cohortId) {
      this.store.reset();
    }
    this.store.setCohortId(cohortId);
    this.store.setLoading(true);
    this.store.setError(null);

    return this.communityService.loadCohortData(cohortId).pipe(
      map((data): true => {
        this.store.applyCohortData(data, requestedForumId);
        this.store.setLoading(false);
        return true;
      }),
      catchError((error: unknown): Observable<true | UrlTree> => {
        this.store.setLoading(false);
        if (
          (error instanceof HttpErrorResponse && error.status === 403) ||
          (error instanceof ApiError && error.problem.status === 403)
        ) {
          this.logger.info('Access denied to community for cohort', cohortId);
          return of(this.router.parseUrl(`/courses/${cohortId}/community/access-denied`));
        }
        this.logger.error('Failed to resolve community access', error);
        this.store.setError('community.errorState');
        return of(true);
      }),
    );
  }

  /**
   * Retries the load for the cohort already in the store. Sends the user to the access-denied
   * view if the retry comes back with a 403, exactly as the guard would.
   */
  retry(): void {
    const cohortId = this.store.currentCohortId();
    if (!cohortId) return;
    this.load(cohortId).subscribe(result => {
      if (result !== true) void this.router.navigateByUrl(result);
    });
  }
}
