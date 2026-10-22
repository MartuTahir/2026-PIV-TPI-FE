import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';

import { AttemptFeedbackService } from './attempt-feedback.service';

describe('AttemptFeedbackService', () => {
  let http: HttpTestingController;
  let service: AttemptFeedbackService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AttemptFeedbackService);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    http.verify({ ignoreCancelled: true });
  });

  it('reuses a corrected result, expires it after 30 seconds and supports explicit refresh', async () => {
    const attempt = signal('a1');
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    const resource = TestBed.runInInjectionContext(() =>
      service.result(() => ({ attemptId: attempt(), challengeId: 'c1' })),
    );
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/a1')
      .flush({ attempt_id: 'a1', status: 'COMPLETED' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('a2');
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/a2')
      .flush({ attempt_id: 'a2', status: 'COMPLETED' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('a1');
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.attemptId).toBe('a1');
    http.expectNone(() => true);

    clock.mockReturnValue(now + 30_001);
    attempt.set('a2');
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/a2')
      .flush({ attempt_id: 'a2', status: 'COMPLETED' });
    await TestBed.inject(ApplicationRef).whenStable();
    service.clearCache();
    resource.reload();
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/a2')
      .flush({ attempt_id: 'a2', status: 'COMPLETED' });
  });

  it('does not cache a pending result or an HTTP failure', async () => {
    const attempt = signal('pending');
    TestBed.runInInjectionContext(() =>
      service.result(() => ({ attemptId: attempt(), challengeId: 'c1' })),
    );
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/pending')
      .flush({ status: 'EVALUATING' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('failed');
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/failed')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('pending');
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/pending')
      .flush({ status: 'COMPLETED' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('failed');
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/failed')
      .flush({ status: 'COMPLETED' });
  });

  it('reads the Motor result through its challenge', () => {
    TestBed.runInInjectionContext(() =>
      service.result(() => ({ attemptId: 'a/1', challengeId: 'c1' })),
    );
    TestBed.tick();
    http.expectOne('/api/engine-challenge/challenges/c1/intentos/a%2F1').flush({});
  });

  it('sends the UI language as Accept-Language on the correction only', () => {
    const attemptId = signal<string | undefined>('a1');
    TestBed.runInInjectionContext(() => {
      service.correction(attemptId);
      service.submission(attemptId);
    });
    TestBed.tick();
    const correction = http.expectOne('/api/practical-challenge/attempts/a1/correction');
    expect(correction.request.headers.get('Accept-Language')).toBe('es-AR');
    correction.flush({});
    const submission = http.expectOne('/api/practical-challenge/attempts/a1/submission');
    expect(submission.request.headers.has('Accept-Language')).toBe(false);
    submission.flush({});
  });

  it('does not request anything while there is no attempt', () => {
    TestBed.runInInjectionContext(() => {
      service.correction(() => undefined);
      service.files(() => undefined);
      service.aiEvaluation(() => undefined);
    });
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('reads the submission diff on demand through Practical and maps its fields', async () => {
    const attempt = signal<string | undefined>(undefined);
    const resource = TestBed.runInInjectionContext(() => service.diff(attempt));
    TestBed.tick();
    http.expectNone(() => true);
    attempt.set('a1');
    TestBed.tick();
    http.expectOne('/api/practical-challenge/attempts/a1/submission/diff').flush({
      attempt_id: 'a1',
      base_sha: 'a'.repeat(40),
      submitted_sha: 'b'.repeat(40),
      truncated: true,
      files: [
        {
          path: 'src/New.java',
          previous_path: 'src/Old.java',
          status: 'RENAMED',
          additions: 0,
          deletions: 0,
          patch: null,
        },
      ],
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.truncated).toBe(true);
    expect(resource.value()?.files[0]).toEqual({
      path: 'src/New.java',
      previousPath: 'src/Old.java',
      status: 'RENAMED',
      additions: 0,
      deletions: 0,
      patch: null,
    });
  });

  it('reads AI evaluation only through Practical and cancels it when the attempt changes', async () => {
    const attempt = signal<string | undefined>(undefined);
    const resource = TestBed.runInInjectionContext(() => service.aiEvaluation(attempt));
    TestBed.tick();
    http.expectNone(() => true);
    attempt.set('a1');
    TestBed.tick();
    const first = http.expectOne('/api/practical-challenge/attempts/a1/ai-evaluation');
    expect(first.request.headers.has('X-Delegated-User')).toBe(false);
    attempt.set('a2');
    TestBed.tick();
    expect(first.cancelled).toBe(true);
    http.expectOne('/api/practical-challenge/attempts/a2/ai-evaluation').flush({
      attempt_id: 'a2',
      course_cohort_id: 'course',
      score: 0,
      current_score: null,
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.attemptId).toBe('a2');
    expect(resource.value()?.score).toBe(0);
  });

  it('filters the own attempt list by challenge across pages', async () => {
    const row = (id: string, challengeId: string, courseId = 'course'): unknown => ({
      challenge_id: challengeId,
      course_id: courseId,
      title: 'T',
      type: 'PRACTICAL',
      detail: { attempt_id: id, attempt_number: 1, status: 'COMPLETED', late: false },
    });
    const resource = TestBed.runInInjectionContext(() =>
      service.challengeAttempts(() => ({ challengeId: 'c1', courseId: 'course' })),
    );
    TestBed.tick();
    http
      .expectOne(req => req.url.includes('/attempts/me?page=0'))
      .flush({ content: [row('a', 'c1')], page: 0, size: 48, total_elements: 2, total_pages: 2 });
    TestBed.tick();
    http
      .expectOne(req => req.url.includes('/attempts/me?page=1'))
      .flush({
        content: [row('b', 'c2'), row('x', 'c1', 'other')],
        page: 1,
        size: 48,
        total_elements: 2,
        total_pages: 2,
      });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.attempts.map(a => a.attemptId)).toEqual(['a']);
  });

  it('reads the history of one student for the teacher route and maps it to the attempt list', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.studentChallengeAttempts(() => ({
        challengeId: 'c1',
        courseId: 'course',
        studentId: 's1',
      })),
    );
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/challenges/c1/attempts?courseId=course&studentId=s1')
      .flush([
        {
          attempt_id: 'a2',
          attempt_number: 2,
          status: 'COMPLETED',
          started_at: '2026-10-09T11:00:00',
          completed_at: '2026-10-09T11:30:00',
          score: 6,
          effective_score: 4.5,
          verdict: 'PASSED',
          closure_reason: null,
          late: false,
        },
        {
          attempt_id: 'a1',
          attempt_number: 1,
          status: 'COMPLETED',
          started_at: '2026-10-09T10:00:00',
          completed_at: '2026-10-09T10:30:00',
          score: 8,
          effective_score: 8,
          verdict: 'PASSED',
          closure_reason: null,
          late: null,
        },
      ]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.courseId).toBe('course');
    expect(resource.value()?.title).toBeNull();
    expect(resource.value()?.attempts.map(a => a.attemptId)).toEqual(['a1', 'a2']);
    expect(resource.value()?.attempts[0]).toEqual({
      attemptId: 'a1',
      attemptNumber: 1,
      status: 'COMPLETED',
      startedAt: '2026-10-09T10:00:00',
      completedAt: '2026-10-09T10:30:00',
      score: 8,
      effectiveScore: 8,
      verdict: 'PASSED',
      closureReason: null,
      late: false,
    });
    expect(resource.value()?.attempts[1]?.effectiveScore).toBe(4.5);
  });

  it('does not request the teacher history without a student', () => {
    TestBed.runInInjectionContext(() => service.studentChallengeAttempts(() => undefined));
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('reads the progress of one student through studentId, apart from the own progress', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.progress(() => ({ courseId: 'course', challengeId: 'c1', studentId: 's1' })),
    );
    TestBed.tick();
    http
      .expectOne('/api/engine-challenge/courses/course/progress?studentId=s1&page=0&size=48')
      .flush({
        content: [{ challenge_id: 'c1', attempts_used: 2, attempts_left: 1, counted_score: 7 }],
        page: 0,
        total_pages: 1,
      });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()).toEqual({ attemptsUsed: 2, attemptsLeft: 1, countedScore: 7 });
  });
});
