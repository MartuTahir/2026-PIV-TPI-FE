import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CohortDashboardService, cohortSummaryEndpoint } from './cohort-dashboard.service';

const settle = async (): Promise<void> => {
  await new Promise(resolve => setTimeout(resolve));
  TestBed.tick();
};

/** The answer of Courses as it travels: snake_case, no envelope. */
const WIRE_SUMMARY = {
  cohort_id: 'cohort-1',
  cohort_status: 'ACTIVE',
  status: 'OK',
  enrollments: { total: 42, by_status: { PENDING: 1, VALIDATED: 38, REJECTED: 3 }, withdrawn: 3 },
  invitations: {
    total: 45,
    counts: { SENT: 2, PENDING_SEND: 1, ENROLLED: 40 },
    expired_count: 1,
    registration_alert_days: 7,
    unfinished_after_alert_days: 1,
  },
  groups: 3,
  professors: 2,
  attendance: { status: 'OK', classes_given: 12, average_percent: 81.5, flagged_students: 4 },
  last_connection_buckets: null,
  generated_at: '2026-10-22T23:00:00Z',
};

describe('cohortSummaryEndpoint', () => {
  it('cohortSummaryEndpoint_cohortId_pointsAtTheCoursesSummary', () => {
    // GIVEN / WHEN / THEN
    expect(cohortSummaryEndpoint('c-1')).toBe('/course/course-cohorts/c-1/summary');
  });

  it('cohortSummaryEndpoint_idWithSpecialCharacters_isEncoded', () => {
    // GIVEN / WHEN / THEN
    expect(cohortSummaryEndpoint('c/1')).toBe('/course/course-cohorts/c%2F1/summary');
  });
});

describe('CohortDashboardService', () => {
  let service: CohortDashboardService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CohortDashboardService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('summaryResource_noCohortYet_sendsNoRequest', () => {
    // GIVEN
    const cohortId = signal<string | undefined>(undefined);

    // WHEN
    TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    TestBed.tick();

    // THEN
    http.expectNone(() => true);
  });

  it('summaryResource_cohortKnown_readsTheCohortSummaryWithoutTheGlobalToast', () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    TestBed.runInInjectionContext(() => service.summaryResource(cohortId));

    // WHEN
    TestBed.tick();

    // THEN
    const request = http.expectOne('/api/course/course-cohorts/cohort-1/summary');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(WIRE_SUMMARY);
  });

  it('summaryResource_wireBody_isReadAsCamelCaseKeepingTheUppercaseKeys', async () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    const summary = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    TestBed.tick();

    // WHEN
    http.expectOne('/api/course/course-cohorts/cohort-1/summary').flush(WIRE_SUMMARY);
    await settle();

    // THEN
    const value = summary.value();
    expect(value?.cohortId).toBe('cohort-1');
    expect(value?.enrollments.byStatus.VALIDATED).toBe(38);
    expect(value?.enrollments.byStatus.PENDING).toBe(1);
    expect(value?.enrollments.withdrawn).toBe(3);
    expect(value?.invitations.unfinishedAfterAlertDays).toBe(1);
    expect(value?.invitations.counts['PENDING_SEND']).toBe(1);
    expect(value?.attendance.classesGiven).toBe(12);
    expect(value?.attendance.averagePercent).toBe(81.5);
    expect(value?.attendance.flaggedStudents).toBe(4);
    expect(value?.generatedAt).toBe('2026-10-22T23:00:00Z');
  });

  it('summaryResource_cohortChanges_readsTheNewCohort', async () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    const summary = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    TestBed.tick();
    http.expectOne('/api/course/course-cohorts/cohort-1/summary').flush(WIRE_SUMMARY);
    await settle();

    // WHEN
    cohortId.set('cohort-2');
    TestBed.tick();

    // THEN: the answer of the previous cohort is gone while the next one loads
    expect(summary.hasValue()).toBe(false);
    http
      .expectOne('/api/course/course-cohorts/cohort-2/summary')
      .flush({ ...WIRE_SUMMARY, cohort_id: 'cohort-2' });
    await settle();
    expect(summary.value()?.cohortId).toBe('cohort-2');
  });

  it('summaryResource_forbidden_reportsTheErrorWithItsStatus', async () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    const summary = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    TestBed.tick();

    // WHEN
    http
      .expectOne('/api/course/course-cohorts/cohort-1/summary')
      .flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    // THEN
    const error = summary.error();
    expect(error).toBeTruthy();
    expect((error as HttpErrorResponse).status).toBe(403);
  });
});
