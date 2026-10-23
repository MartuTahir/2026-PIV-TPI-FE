import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Observable, firstValueFrom, isObservable, of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { CohortMembership } from './cohort-membership.model';
import { CohortMembershipService } from './cohort-membership.service';
import { ACCESS_DENIED_PATH, cohortMembershipGuard } from './cohort-membership.guard';

class CohortMembershipServiceStub {
  nextResponse: Observable<CohortMembership> = of({
    courseCohortId: 'cohort-1',
    role: 'STUDENT',
    canRead: true,
    canWrite: false,
  });

  getMembership(_cohortId: string): Observable<CohortMembership> {
    return this.nextResponse;
  }
}

function routeSnapshotWith(params: Record<string, string>): ActivatedRouteSnapshot {
  return {
    paramMap: {
      get: (key: string) => params[key] ?? null,
    },
  } as unknown as ActivatedRouteSnapshot;
}

describe('cohortMembershipGuard', () => {
  let membershipService: CohortMembershipServiceStub;

  beforeEach(() => {
    membershipService = new CohortMembershipServiceStub();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CohortMembershipService, useValue: membershipService },
      ],
    });
  });

  /** Runs the guard and always resolves to a single result, whatever shape the guard returned. */
  function runGuard(params: Record<string, string>): Promise<unknown> {
    const result = TestBed.runInInjectionContext(() =>
      cohortMembershipGuard(routeSnapshotWith(params), {} as RouterStateSnapshot),
    );
    const result$ = isObservable(result) ? result : of(result);
    return firstValueFrom(result$);
  }

  it('allows activation when the user belongs to the cohort', async () => {
    const result = await runGuard({ cohortId: 'cohort-1' });

    expect(result).toBe(true);
  });

  it('redirects to access-denied when the route has no cohort id param', async () => {
    const result = await runGuard({});

    expect((result as UrlTree).toString()).toBe(ACCESS_DENIED_PATH);
  });

  it('redirects to access-denied on a 403 response', async () => {
    membershipService.nextResponse = throwError(() => new HttpErrorResponse({ status: 403 }));

    const result = await runGuard({ cohortId: 'cohort-1' });

    expect((result as UrlTree).toString()).toBe(ACCESS_DENIED_PATH);
  });

  it('lets a server failure through so the cohort explains it, instead of denying access', async () => {
    membershipService.nextResponse = throwError(() => new HttpErrorResponse({ status: 500 }));

    const result = await runGuard({ cohortId: 'cohort-1' });

    expect(result).toBe(true);
  });

  it('redirects to access-denied when the cohort does not exist', async () => {
    membershipService.nextResponse = throwError(() => new HttpErrorResponse({ status: 404 }));

    const result = await runGuard({ cohortId: 'cohort-1' });

    expect((result as UrlTree).toString()).toBe(ACCESS_DENIED_PATH);
  });
});
