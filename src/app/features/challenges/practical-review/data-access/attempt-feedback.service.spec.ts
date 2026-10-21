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

  const REVIEW = (id: string): string => `/api/engine-challenge/attempts/${id}/review`;
  const COUNTED = (course: string, node: string): string =>
    `/api/engine-challenge/courses/${course}/students/me/nodes/${node}/challenges/c1/counted-attempt`;

  it('reuses a review with feedback, expires it after 30 seconds and supports explicit refresh', async () => {
    const attempt = signal('a1');
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    const resource = TestBed.runInInjectionContext(() => service.review(attempt));
    TestBed.tick();
    http.expectOne(REVIEW('a1')).flush({ attempt_id: 'a1', feedback_state: 'AVAILABLE' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('a2');
    TestBed.tick();
    http.expectOne(REVIEW('a2')).flush({ attempt_id: 'a2', feedback_state: 'AVAILABLE' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('a1');
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.attemptId).toBe('a1');
    http.expectNone(() => true);

    clock.mockReturnValue(now + 30_001);
    attempt.set('a2');
    TestBed.tick();
    http.expectOne(REVIEW('a2')).flush({ attempt_id: 'a2', feedback_state: 'AVAILABLE' });
    await TestBed.inject(ApplicationRef).whenStable();
    service.clearCache();
    resource.reload();
    TestBed.tick();
    http.expectOne(REVIEW('a2')).flush({ attempt_id: 'a2', feedback_state: 'AVAILABLE' });
  });

  for (const state of [
    'NOT_CORRECTED',
    'WITHHELD_BY_POLICY',
    'TEMPORARILY_UNAVAILABLE',
    'NO_HISTORICAL_REFERENCE',
  ]) {
    it(`does not cache a review in state ${state}, which may still change`, async () => {
      const attempt = signal('a1');
      TestBed.runInInjectionContext(() => service.review(attempt));
      TestBed.tick();
      http.expectOne(REVIEW('a1')).flush({ attempt_id: 'a1', feedback_state: state });
      await TestBed.inject(ApplicationRef).whenStable();
      attempt.set('a2');
      TestBed.tick();
      http.expectOne(REVIEW('a2')).flush({ attempt_id: 'a2', feedback_state: 'AVAILABLE' });
      await TestBed.inject(ApplicationRef).whenStable();
      attempt.set('a1');
      TestBed.tick();
      http.expectOne(REVIEW('a1')).flush({ attempt_id: 'a1', feedback_state: 'AVAILABLE' });
    });
  }

  it('does not cache a failed review read', async () => {
    const attempt = signal('failed');
    TestBed.runInInjectionContext(() => service.review(attempt));
    TestBed.tick();
    http.expectOne(REVIEW('failed')).flush({}, { status: 503, statusText: 'Unavailable' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('other');
    TestBed.tick();
    http.expectOne(REVIEW('other')).flush({ attempt_id: 'other', feedback_state: 'AVAILABLE' });
    await TestBed.inject(ApplicationRef).whenStable();
    attempt.set('failed');
    TestBed.tick();
    http.expectOne(REVIEW('failed')).flush({ attempt_id: 'failed', feedback_state: 'AVAILABLE' });
  });

  it('reads the review by attempt id alone, without the challenge', () => {
    TestBed.runInInjectionContext(() => service.review(() => 'a/1'));
    TestBed.tick();
    const request = http.expectOne(REVIEW('a%2F1'));
    expect(request.request.url).not.toContain('/challenges/');
    request.flush({});
  });

  it('sends the UI language as Accept-Language on the review and not on the submission', () => {
    const attemptId = signal<string | undefined>('a1');
    TestBed.runInInjectionContext(() => {
      service.review(attemptId);
      service.submission(attemptId);
    });
    TestBed.tick();
    const review = http.expectOne(REVIEW('a1'));
    expect(review.request.headers.get('Accept-Language')).toBe('es-AR');
    review.flush({});
    const submission = http.expectOne('/api/practical-challenge/attempts/a1/submission');
    expect(submission.request.headers.has('Accept-Language')).toBe(false);
    submission.flush({});
  });

  it('no longer reads the latest correction from Practical', () => {
    TestBed.runInInjectionContext(() => service.review(() => 'a1'));
    TestBed.tick();
    http.expectOne(REVIEW('a1')).flush({});
    http.expectNone('/api/practical-challenge/attempts/a1/correction');
  });

  it('does not request anything while there is no attempt', () => {
    TestBed.runInInjectionContext(() => {
      service.review(() => undefined);
      service.countedAttempt(() => undefined);
      service.files(() => undefined);
      service.aiEvaluation(() => undefined);
    });
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('reads the counted attempt of the node for the signed-in student', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.countedAttempt(() => ({ courseId: 'k 1', nodeId: 'n/1', challengeId: 'c1' })),
    );
    TestBed.tick();
    const request = http.expectOne(COUNTED('k%201', 'n%2F1'));
    expect(request.request.method).toBe('GET');
    request.flush({
      state: 'COUNTED',
      counted_attempt_id: 'a2',
      counted_attempt_rule: 'BEST',
      attempts_used: 2,
      attempts_left: 1,
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.countedAttemptId).toBe('a2');
    expect(resource.value()?.countedAttemptRule).toBe('BEST');
    expect(resource.value()?.attemptsLeft).toBe(1);
  });

  it('reuses the counted attempt of the same node within 30 seconds', async () => {
    const node = signal('n1');
    TestBed.runInInjectionContext(() =>
      service.countedAttempt(() => ({ courseId: 'k1', nodeId: node(), challengeId: 'c1' })),
    );
    TestBed.tick();
    http.expectOne(COUNTED('k1', 'n1')).flush({ state: 'NO_ATTEMPTS', attempts_left: 3 });
    await TestBed.inject(ApplicationRef).whenStable();
    node.set('n2');
    TestBed.tick();
    http.expectOne(COUNTED('k1', 'n2')).flush({ state: 'NO_ATTEMPTS', attempts_left: 3 });
    await TestBed.inject(ApplicationRef).whenStable();
    node.set('n1');
    TestBed.tick();
    http.expectNone(COUNTED('k1', 'n1'));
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
});
