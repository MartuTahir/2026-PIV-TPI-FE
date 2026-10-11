import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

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

  function flushContext(): void {
    http.expectOne(root).flush({
      id: 'challenge-1',
      status: 'PUBLISHED',
      current_version: 2,
      type: 'PRACTICAL',
    });
    http
      .expectOne(root + '/versiones')
      .flush([{ id: 'version-2', version_number: 2, title: 'Real challenge' }]);
    http.expectOne(courses).flush({ id: 'cohort-1' });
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
  const history = (studentId: string): string =>
    root + '/attempts?courseId=cohort-1&studentId=' + studentId;

  it('loads every roster/enrollment page and one cohort-scoped history per validated student', () => {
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
    http.expectOne(history('s1')).flush([
      {
        attempt_id: 'a1',
        attempt_number: 1,
        status: 'COMPLETED',
        score: 8,
        effective_score: 6.4,
        verdict: 'FAILED',
        late: true,
      },
      { attempt_id: 'a2', attempt_number: 2, status: 'STARTED', started_at: '2026-10-04T10:00:00' },
    ]);
    http.expectOne(history('s2')).flush([]);
    // No challenge-wide listing, per-attempt detail or request for a never-validated student.
    http.expectNone(root + '/intentos');
    http.expectNone(history('s3'));
    expect(result?.enrollments).toHaveLength(3);
    expect(result?.roster).toHaveLength(3);
    expect(result?.challenge.title).toBe('Real challenge');
    expect(result?.failedStudentIds).toEqual([]);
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
  it('resolves a cohort with no students without a fabricated fallback', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext();
    flushPage('enrollments', []);
    flushPage('students', []);
    expect(result?.attempts).toEqual([]);
    expect(result?.rosterUnavailable).toBe(false);
  });
  it('keeps the students that loaded and flags the one whose history failed', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext();
    flushPage('enrollments', [enrolled('s1'), enrolled('s2')]);
    flushPage('students', []);
    http.expectOne(history('s1')).flush([{ attempt_id: 'a1', status: 'STARTED' }]);
    http.expectOne(history('s2')).flush({}, { status: 500, statusText: 'Server Error' });
    expect(result?.attempts).toHaveLength(1);
    expect(result?.failedStudentIds).toEqual(['s2']);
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
  it('fails the query when every history is rejected, keeping the HTTP status', () => {
    const next = vi.fn();
    const error = vi.fn();
    service.load(context).subscribe({ next, error });
    flushContext();
    flushPage('enrollments', [enrolled('s1')]);
    flushPage('students', []);
    http.expectOne(history('s1')).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));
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
    // Catalogue, version history, cohort, roster and enrollments.
    expect(pending.length).toBe(5);
    selected.set(undefined);
    TestBed.tick();
    expect(pending.every(request => request.cancelled)).toBe(true);
    expect(resource.value()).toBeUndefined();
  });
});
