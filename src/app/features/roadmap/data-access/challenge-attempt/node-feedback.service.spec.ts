import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { NodeFeedbackService } from './node-feedback.service';

describe('NodeFeedbackService', () => {
  let service: NodeFeedbackService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
      ],
    });
    service = TestBed.inject(NodeFeedbackService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads a counted attempt and its summary with the active language and no mutations', async () => {
    const countedPromise = new Promise<unknown>(resolve =>
      service.countedAttempt('course-1', 'node-1', 'challenge-1').subscribe(resolve),
    );
    const countedRequest = http.expectOne(
      '/api/engine-challenge/courses/course-1/students/me/nodes/node-1/challenges/challenge-1/counted-attempt',
    );
    expect(countedRequest.request.method).toBe('GET');
    countedRequest.flush({
      state: 'COUNTED',
      counted_attempt_id: 'attempt-1',
      counted_score: 82,
      verdict: 'PASSED',
      attempts_left: 1,
    });
    await expect(countedPromise).resolves.toEqual({
      state: 'COUNTED',
      countedAttemptId: 'attempt-1',
      countedScore: 82,
      verdict: 'PASSED',
      attemptsLeft: 1,
    });

    const summaryPromise = new Promise<unknown>(resolve =>
      service.summary('attempt-1').subscribe(resolve),
    );
    const summaryRequest = http.expectOne('/api/engine-challenge/attempts/attempt-1/summary');
    expect(summaryRequest.request.method).toBe('GET');
    expect(summaryRequest.request.headers.get('Accept-Language')).toBe('es');
    summaryRequest.flush({
      feedback_state: 'AVAILABLE',
      summary_items: [
        { severity: 'warning', message: 'Revisar', code: 'R1', file: 'main.java', line: 4 },
      ],
    });
    await expect(summaryPromise).resolves.toEqual({
      feedbackState: 'AVAILABLE',
      summaryItems: [
        { severity: 'warning', message: 'Revisar', code: 'R1', file: 'main.java', line: 4 },
      ],
    });
  });

  it('reads the summary quietly, keeping the language, for a screen that shows the failure', () => {
    service.summary('attempt-1', { quiet: true }).subscribe();
    service.summary('attempt-2').subscribe();

    const quiet = http.expectOne('/api/engine-challenge/attempts/attempt-1/summary');
    const loud = http.expectOne('/api/engine-challenge/attempts/attempt-2/summary');
    expect(quiet.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(quiet.request.headers.get('Accept-Language')).toBe('es');
    expect(loud.request.context.get(SKIP_ERROR_TOAST)).toBe(false);
    quiet.flush({ feedback_state: 'AVAILABLE', summary_items: [] });
    loud.flush({ feedback_state: 'AVAILABLE', summary_items: [] });
  });
});
