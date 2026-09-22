import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../http/http-generic.service';
import { CohortMembership } from './cohort-membership.model';
import { CohortMembershipService } from './cohort-membership.service';

class HttpGenericServiceStub {
  getCalls: string[] = [];
  nextResponse: Observable<CohortMembership> = of({
    courseCohortId: 'cohort-1',
    role: 'STUDENT',
    canRead: true,
    canWrite: false,
  });

  get<T>(endpoint: string, _options?: RequestOptions): Observable<T> {
    this.getCalls.push(endpoint);
    return this.nextResponse as unknown as Observable<T>;
  }
}

describe('CohortMembershipService', () => {
  let service: CohortMembershipService;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(CohortMembershipService);
  });

  it('fetches the membership of a Course Cohort', () => {
    let membership: CohortMembership | undefined;
    service.getMembership('cohort-1').subscribe(value => (membership = value));

    expect(httpService.getCalls).toEqual(['/course/course-cohorts/cohort-1/membership']);
    expect(membership?.role).toBe('STUDENT');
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
});
