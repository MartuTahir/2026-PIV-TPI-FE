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
    http.expectOne(root).flush({ id: 'challenge-1', title: 'Real challenge' });
    http.expectOne(courses).flush({ id: 'cohort-1' });
  }
  function flushEmptyStudents(): void {
    for (const suffix of ['enrollments', 'students']) {
      http
        .expectOne(courses + '/' + suffix + '?page=0&size=100')
        .flush({ content: [], page: 0, total_pages: 0 });
    }
  }

  it('loads every roster/enrollment page and resolves/filter attempts using their details', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext();
    for (const suffix of ['enrollments', 'students']) {
      http
        .expectOne(courses + '/' + suffix + '?page=0&size=100')
        .flush({ content: [{ student_id: 's1' }], page: 0, total_pages: 2 });
      http
        .expectOne(courses + '/' + suffix + '?page=1&size=100')
        .flush({ content: [{ student_id: 's2' }], page: 1, total_pages: 2 });
    }
    http
      .expectOne(root + '/intentos')
      .flush([{ attempt_id: 'a1' }, { attempt_id: 'a2' }, { attempt_id: 'a1' }]);
    http.expectOne(root + '/intentos/a1').flush({
      attempt_id: 'a1',
      challenge_id: 'challenge-1',
      course_id: 'cohort-1',
      student_id: 's1',
      status: 'COMPLETED',
      score: 0,
    });
    http.expectOne(root + '/intentos/a2').flush({
      attempt_id: 'a2',
      challenge_id: 'challenge-1',
      course_id: 'other',
      student_id: 's2',
    });
    expect(result?.enrollments).toHaveLength(2);
    expect(result?.roster).toHaveLength(2);
    expect(result?.attempts).toEqual([expect.objectContaining({ attemptId: 'a1', score: 0 })]);
  });
  it('resolves a challenge with no attempts without a fabricated fallback', () => {
    let result: TrackingSnapshot | undefined;
    service.load(context).subscribe(value => (result = value));
    flushContext();
    flushEmptyStudents();
    http.expectOne(root + '/intentos').flush([]);
    expect(result?.attempts).toEqual([]);
  });
  it('fails the complete query rather than publishing misleading totals after a detail 403', () => {
    const next = vi.fn();
    const error = vi.fn();
    service.load(context).subscribe({ next, error });
    flushContext();
    flushEmptyStudents();
    http.expectOne(root + '/intentos').flush([{ attempt_id: 'a1' }]);
    http.expectOne(root + '/intentos/a1').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });
  it('rejects a repeated pagination page instead of looping indefinitely', () => {
    const error = vi.fn();
    service.load(context).subscribe({ error });
    flushContext();
    http
      .expectOne(courses + '/students?page=0&size=100')
      .flush({ content: [], page: 0, total_pages: 0 });
    http.expectOne(root + '/intentos').flush([]);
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
  it('does not query without context and cancels outstanding requests when context changes', () => {
    const selected = signal<TrackingContext | undefined>(undefined);
    const resource = TestBed.runInInjectionContext(() => service.resource(selected));
    TestBed.tick();
    http.expectNone(() => true);
    selected.set(context);
    TestBed.tick();
    const pending = http.match(() => true);
    expect(pending.length).toBe(5);
    selected.set(undefined);
    TestBed.tick();
    expect(pending.every(request => request.cancelled)).toBe(true);
    expect(resource.value()).toBeUndefined();
  });
});
