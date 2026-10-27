import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST, skipErrorToast } from '../../../core/http';
import { CohortMembership } from './cohort-membership.model';
import { CohortMembershipService } from './cohort-membership.service';

class HttpGenericServiceStub {
  getCalls: string[] = [];
  lastOptions: RequestOptions | undefined;
  nextResponse: Observable<CohortMembership> = of({
    courseCohortId: 'cohort-1',
    role: 'STUDENT',
    canRead: true,
    canWrite: false,
  });

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getCalls.push(endpoint);
    this.lastOptions = options;
    return this.nextResponse as unknown as Observable<T>;
  }
}

class AuthServiceStub {
  readonly isAuthenticated = signal(true);
}

describe('CohortMembershipService', () => {
  let service: CohortMembershipService;
  let httpService: HttpGenericServiceStub;
  let authService: AuthServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    authService = new AuthServiceStub();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: HttpGenericService, useValue: httpService },
        { provide: AuthService, useValue: authService },
      ],
    });
    service = TestBed.inject(CohortMembershipService);
  });

  it('fetches the membership of a Course Cohort', () => {
    let membership: CohortMembership | undefined;
    service.getMembership('cohort-1').subscribe(value => (membership = value));

    expect(httpService.getCalls).toEqual(['/course/course-cohorts/cohort-1/membership']);
    expect(membership?.role).toBe('STUDENT');
    // The guards show the access-denied page themselves: no global toast.
    expect(httpService.lastOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends the options of the call that starts the request, such as a muted error toast', () => {
    const context = skipErrorToast();
    service.getMembership('cohort-1', { context }).subscribe();

    expect(httpService.lastOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reuses the cached result for repeated calls to the same cohort', () => {
    service.getMembership('cohort-1').subscribe();
    service.getMembership('cohort-1').subscribe();
    service.getMembership('cohort-1').subscribe();

    expect(httpService.getCalls.length).toBe(1);
  });

  it('drops the previous cohort from the cache when a different one is activated', () => {
    service.getMembership('cohort-1').subscribe();
    service.getMembership('cohort-2').subscribe();
    service.getMembership('cohort-1').subscribe();

    expect(httpService.getCalls).toEqual([
      '/course/course-cohorts/cohort-1/membership',
      '/course/course-cohorts/cohort-2/membership',
      '/course/course-cohorts/cohort-1/membership',
    ]);
  });

  it('does not cache a failed request, so a retry issues a new call', () => {
    httpService.nextResponse = throwError(() => new Error('network error'));

    service.getMembership('cohort-1').subscribe({ error: () => undefined });
    service.getMembership('cohort-1').subscribe({ error: () => undefined });

    expect(httpService.getCalls.length).toBe(2);
  });

  it('clears every cached cohort on clearAll', () => {
    service.getMembership('cohort-1').subscribe();
    service.clearAll();
    service.getMembership('cohort-1').subscribe();

    expect(httpService.getCalls.length).toBe(2);
  });

  it('clears the cache reactively when the session ends, without AuthService calling back into it', () => {
    service.getMembership('cohort-1').subscribe();
    authService.isAuthenticated.set(false);
    TestBed.tick();

    service.getMembership('cohort-1').subscribe();

    expect(httpService.getCalls.length).toBe(2);
  });
});
