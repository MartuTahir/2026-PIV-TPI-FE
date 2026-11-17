import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { TrackingContext, TrackingSnapshot } from './submission-tracking.models';
import { SubmissionTrackingService } from './submission-tracking.service';

const context = { challengeId: 'challenge-1', cohortId: 'cohort-1' };
const root = '/api/engine-challenge/challenges/challenge-1';
const courses = '/api/course/course-cohorts/cohort-1';

describe('SubmissionTrackingService', () => {
  let service: SubmissionTrackingService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(SubmissionTrackingService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify({ ignoreCancelled: true }));

  const participants = courses + '/participants?page=0&size=100&role=STUDENT';
  const summary = root + '/summary';
  const summaryBody = {
    challenge_id: 'challenge-1',
    title: 'Real challenge',
    status: 'PUBLISHED',
    current_version: 2,
    type: 'PRACTICAL',
  };
  function flushContext(people: object[] = []): void {
    http.expectOne(summary).flush(summaryBody);
    http.expectOne(courses).flush({ id: 'cohort-1' });
    http.expectOne(participants).flush({ content: people, page: 0, total_pages: 1 });
  }
  function flushPage(suffix: string, content: unknown[]): void {
    http
      .expectOne(courses + '/' + suffix + '?page=0&size=100')
      .flush({ content, page: 0, total_pages: content.length ? 1 : 0 });
  }
  const enrolled = (studentId: string, extra: object = {}): object => ({
    student_id: studentId,
    course_cohort_id: 'cohort-1',
    status: 'VALIDATED',
    ...extra,
  });
  const attemptsPath = '/api/engine-challenge/courses/cohort-1/challenges/challenge-1/attempts';
  const attemptsPage = (page: number): string => `${attemptsPath}?page=${page}&size=500`;
  const attempts = attemptsPage(0);
  const attempt = (id: string, studentId: string, extra: object = {}): object => ({
    attempt_id: id,
    student_id: studentId,
    course_id: 'cohort-1',
    challenge_id: 'challenge-1',
    ...extra,
  });

  it('loads every roster/enrollment page and the cohort attempts in one request', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext();
    for (const suffix of ['enrollments', 'students']) {
      http
        .expectOne(courses + '/' + suffix + '?page=0&size=100')
        .flush({ content: [enrolled('s1')], page: 0, total_pages: 2 });
      http.expectOne(courses + '/' + suffix + '?page=1&size=100').flush({
        content: [enrolled('s2'), enrolled('s3', { status: 'PENDING' })],
        page: 1,
        total_pages: 2,
      });
    }
    http.expectOne(attempts).flush([
      attempt('a1', 's1', {
        attempt_number: 1,
        status: 'COMPLETED',
        score: 8,
        effective_score: 6.4,
        verdict: 'FAILED',
        late: true,
      }),
      attempt('a2', 's1', {
        attempt_number: 2,
        status: 'STARTED',
        started_at: '2026-10-04T10:00:00',
      }),
      // A student whose enrollment was never validated stays out, as before.
      attempt('a3', 's3', { attempt_number: 1, status: 'STARTED' }),
    ]);
    // No per-student history and no per-attempt detail.
    http.expectNone(request => request.url.startsWith(root + '/attempts'));
    http.expectNone(root + '/intentos');
    expect(result?.enrollments).toHaveLength(3);
    expect(result?.roster).toHaveLength(3);
    expect(result?.challenge.title).toBe('Real challenge');
    expect(result?.attempts).toEqual([
      expect.objectContaining({ attemptId: 'a2', studentId: 's1', courseId: 'cohort-1' }),
      expect.objectContaining({
        attemptId: 'a1',
        studentId: 's1',
        score: 8,
        effectiveScore: 6.4,
        late: true,
        verdict: 'FAILED',
      }),
    ]);
  });
  it('names the students by user id from the participants list, whatever the legajo', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext([
      { user_id: 's1', full_name: 'Ana Perez', role: 'STUDENT' },
      { user_id: 's2', first_name: 'Luis', last_name: 'Gomez', role: 'STUDENT' },
    ]);
    flushPage('students', []);
    flushPage('enrollments', [enrolled('s1')]);
    http.expectOne(attempts).flush([]);
    expect(result?.names.get('s1')).toBe('Ana Perez');
    expect(result?.names.get('s2')).toBe('Luis Gomez');
  });
  it('degrades to the roster names when the participants list is refused', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    http.expectOne(summary).flush(summaryBody);
    http.expectOne(courses).flush({ id: 'cohort-1' });
    http.expectOne(participants).flush({}, { status: 403, statusText: 'Forbidden' });
    flushPage('students', []);
    flushPage('enrollments', []);
    expect(result?.names.size).toBe(0);
    expect(result?.rosterUnavailable).toBe(false);
  });
  it('resolves a cohort with no students without a fabricated fallback', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext();
    flushPage('enrollments', []);
    flushPage('students', []);
    expect(result?.attempts).toEqual([]);
    expect(result?.rosterUnavailable).toBe(false);
  });
  it('degrades to unavailable names when only the roster fails', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext();
    flushPage('enrollments', []);
    http
      .expectOne(courses + '/students?page=0&size=100')
      .flush({}, { status: 500, statusText: 'Server Error' });
    expect(result?.roster).toEqual([]);
    expect(result?.rosterUnavailable).toBe(true);
  });
  it('fails the query when the attempts read is rejected, keeping the HTTP status', () => {
    const next = vi.fn();
    const error = vi.fn();
    service.load(context).subscribe({ next, error });
    flushContext();
    flushPage('enrollments', [enrolled('s1')]);
    flushPage('students', []);
    http.expectOne(attempts).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));
  });
  it('keeps the challenge, cohort and attempts reads out of the global toast', () => {
    service.load(context).subscribe();
    const catalog = http.expectOne(summary);
    const cohort = http.expectOne(courses);
    // The page shows the load failure in its own callout, so the toast would repeat it.
    expect(catalog.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(cohort.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    catalog.flush(summaryBody);
    cohort.flush({ id: 'cohort-1' });
    http.expectOne(participants).flush({ content: [], page: 0, total_pages: 0 });
    flushPage('students', []);
    flushPage('enrollments', [enrolled('s1')]);
    expect(http.expectOne(attempts).request.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });
  it('reads every page of the attempts list announced by X-Total-Count', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext();
    flushPage('enrollments', [enrolled('s1')]);
    flushPage('students', []);
    const firstPage = Array.from({ length: 500 }, (_, index) =>
      attempt(`a${index}`, 's1', { started_at: '2026-10-01T10:00:00' }),
    );
    http.expectOne(attemptsPage(0)).flush(firstPage, { headers: { 'X-Total-Count': '501' } });
    http
      .expectOne(attemptsPage(1))
      .flush([attempt('last', 's1', { started_at: '2026-10-02T10:00:00' })], {
        headers: { 'X-Total-Count': '501' },
      });
    expect(result?.attempts).toHaveLength(501);
    expect(result?.attempts[0]?.attemptId).toBe('last');
  });
  it('refreshes only the attempts of a loaded tracking, keeping the rest', () => {
    let loaded: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (loaded = value));
    flushContext();
    flushPage('enrollments', [enrolled('s1')]);
    flushPage('students', []);
    http.expectOne(attempts).flush([], { headers: { 'X-Total-Count': '0' } });

    let refreshed: TrackingSnapshot | undefined;
    service.refreshAttempts(loaded!).subscribe(value => (refreshed = value));
    const read = http.expectOne(attempts);
    expect(read.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    read.flush([attempt('a1', 's1', { status: 'SUBMITTED' })], {
      headers: { 'X-Total-Count': '1' },
    });

    // No summary, cohort, roster or enrollment read: http.verify() fails on any of them.
    expect(refreshed?.attempts.map(item => item.attemptId)).toEqual(['a1']);
    expect(refreshed?.cohort).toBe(loaded?.cohort);
  });
  it('rejects a repeated pagination page instead of looping indefinitely', () => {
    const error = vi.fn();
    service.load(context).subscribe({ error });
    flushContext();
    flushPage('students', []);
    http
      .expectOne(courses + '/enrollments?page=0&size=100')
      .flush({ content: [{}], page: 0, total_pages: 2 });
    http
      .expectOne(courses + '/enrollments?page=1&size=100')
      .flush({ content: [{}], page: 0, total_pages: 2 });
    expect(error).toHaveBeenCalled();
  });
  it('uses the real annulment endpoint and preserves the reason', () => {
    service.annul(context, 'attempt-1', '  Teacher decision  ').subscribe();
    const request = http.expectOne(root + '/intentos/attempt-1/anulacion');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ reason: 'Teacher decision' });
    // The page explains the failure next to the reason, so the global toast stays quiet.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ status: 'FAILED', closure_reason: 'CANCELLED' });
  });
  it('uses the engine manual grading endpoint with the score', () => {
    service.grade(context, 'attempt-1', 85.5).subscribe();
    const request = http.expectOne(root + '/intentos/attempt-1/calificacion');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ score: 85.5 });
    request.flush(null);
  });
  it('does not query without context and cancels outstanding requests when context changes', () => {
    const selected = signal<TrackingContext | undefined>(undefined);
    const resource = TestBed.runInInjectionContext(() => service.resource(selected));
    TestBed.tick();
    http.expectNone(() => true);
    selected.set(context);
    TestBed.tick();
    const pending = http.match(() => true);
    // Challenge summary, cohort, participants, roster and enrollments.
    expect(pending.length).toBe(5);
    selected.set(undefined);
    TestBed.tick();
    expect(pending.every(request => request.cancelled)).toBe(true);
    expect(resource.value()).toBeUndefined();
  });
});
