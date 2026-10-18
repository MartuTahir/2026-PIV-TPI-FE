import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { PracticalReviewPageComponent } from './practical-review-page.component';

const MOTOR = (id: string): string => `/api/engine-challenge/challenges/c1/intentos/${id}`;
const PRACTICAL = (id: string, tail: string): string =>
  `/api/practical-challenge/attempts/${id}/${tail}`;

const motor = (patch: Record<string, unknown> = {}): Record<string, unknown> => ({
  attempt_id: 'a1',
  challenge_id: 'c1',
  course_id: 'course',
  attempt_number: 1,
  status: 'COMPLETED',
  score: 8,
  verdict: 'PASSED',
  closure_reason: null,
  ...patch,
});

const listRow = (id: string, number: number, effective: number): unknown => ({
  challenge_id: 'c1',
  course_id: 'course',
  title: 'Sorting',
  type: 'PRACTICAL',
  detail: {
    attempt_id: id,
    attempt_number: number,
    status: 'COMPLETED',
    score: effective,
    effective_score: effective,
    verdict: 'PASSED',
    late: false,
  },
});

const correction = (attemptId = 'a1'): Record<string, unknown> => ({
  attempt_id: attemptId,
  status: 'COMPLETED',
  quality: 0,
  feedback_items: [
    {
      severity: 'ERROR',
      dimension: 'CORRECTNESS',
      message: 'texto del back',
      message_key: 'feedback.case.failed',
      code: 'PRACTICAL_FEEDBACK_CASE_FAILED',
      params: { caseName: 'empty' },
    },
  ],
  dimensions: [
    {
      dimension: 'CORRECTNESS',
      state: 'COMPLETED',
      sub_score: 30,
      weight: 50,
      contribution: 15,
      evidence: { tests_passed: 3, tests_total: 10, failed_cases: ['empty'] },
    },
  ],
  rubric: null,
  evaluated_at: '2026-10-09T12:00:00Z',
});

describe('PracticalReviewPageComponent', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PracticalReviewPageComponent>;
  let attemptParam: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /** Lets effects and resources run; never waits for a pending HTTP request. */
  const tick = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    fixture.detectChanges();
  };

  const open = async (query: Record<string, string> = { challengeId: 'c1' }): Promise<void> => {
    attemptParam = new BehaviorSubject(convertToParamMap({ attemptId: 'a1' }));
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ attemptId: 'a1' }),
              queryParamMap: convertToParamMap(query),
            },
            paramMap: attemptParam,
            queryParamMap: of(convertToParamMap(query)),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PracticalReviewPageComponent);
    await tick();
  };

  /** The history is requested once the result is known; answer it and the progress it triggers. */
  const answerList = async (rows: unknown[] = []): Promise<void> => {
    await tick();
    http
      .match(req => req.url.includes('/attempts/me'))
      .forEach(req =>
        req.flush({
          content: rows,
          page: 0,
          size: 48,
          total_elements: rows.length,
          total_pages: 1,
        }),
      );
    await tick();
    http
      .match(req => req.url.includes('/courses/'))
      .forEach(req => req.flush({ content: [], page: 0, total_pages: 1 }));
  };

  /** Opens the page with a visible grade and answers the Motor reads. */
  const openReady = async (rows: unknown[] = []): Promise<void> => {
    await open();
    http.expectOne(MOTOR('a1')).flush(motor());
    await answerList(rows);
    await tick();
  };

  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('shows "not available" and calls nothing when the challenge id is missing', async () => {
    await open({});
    http.expectNone(() => true);
    expect(text()).toContain('practicalReview.states.unavailable.title');
  });

  it('rejects ids that are not plain tokens without calling anything', async () => {
    await open({ challengeId: '../admin' });
    http.expectNone(() => true);
    expect(text()).toContain('practicalReview.states.unavailable.title');
  });

  for (const status of [404, 403]) {
    it(`shows the same "not available" state on ${status} and never calls Practical`, async () => {
      await open();
      http.expectOne(MOTOR('a1')).flush({}, { status, statusText: 'No' });
      await answerList();
      await tick();
      expect(text()).toContain('practicalReview.states.unavailable.title');
      expect(text()).not.toContain('practicalReview.metrics.label');
      http.expectNone(req => req.url.includes('/practical-challenge/'));
    });
  }

  it('does not call Practical while Motor hides the grade', async () => {
    await open();
    http.expectOne(MOTOR('a1')).flush(motor({ score: null, verdict: null }));
    await answerList();
    await tick();
    expect(text()).toContain('practicalReview.states.hidden.title');
    http.expectNone(req => req.url.includes('/practical-challenge/'));
  });

  it('does not call Practical for an attempt that is not corrected', async () => {
    await open();
    http.expectOne(MOTOR('a1')).flush(motor({ status: 'STARTED', score: null, verdict: null }));
    await answerList();
    await tick();
    expect(text()).toContain('practicalReview.states.notCorrected.title');
    http.expectNone(req => req.url.includes('/practical-challenge/'));
  });

  it('does not present the original score as the effective one when the history fails', async () => {
    await open();
    http.expectOne(MOTOR('a1')).flush(motor({ attempt_number: 2, score: 8 }));
    await tick();
    http
      .match(req => req.url.includes('/attempts/me'))
      .forEach(req => req.flush({}, { status: 500, statusText: 'Down' }));
    await tick();
    expect(text()).toContain('practicalReview.metrics.original.label');
    expect(text()).not.toContain('practicalReview.metrics.attempt.label');
    expect(text()).not.toContain('practicalReview.metrics.attempt.penalized');
    // The technical reads start with a visible grade; this test does not look at them.
    http.match(() => true).forEach(req => req.flush({}));
  });

  it('shows the penalized score and the original one when the history loads', async () => {
    await open();
    http.expectOne(MOTOR('a1')).flush(motor({ attempt_number: 2, score: 8 }));
    await tick();
    const row = listRow('a1', 2, 6.4) as { detail: Record<string, unknown> };
    row.detail['score'] = 8;
    await answerList([row]);
    await tick();
    expect(text()).toContain('practicalReview.metrics.attempt.label');
    expect(text()).toContain('practicalReview.metrics.attempt.penalized');
    expect(text()).not.toContain('practicalReview.metrics.original.label');
    // The technical reads start with a visible grade; this test does not look at them.
    http.match(() => true).forEach(req => req.flush({}));
  });

  it('reads the history and the progress for the course of the reviewed attempt', async () => {
    await open();
    http.expectOne(MOTOR('a1')).flush(motor({ course_id: 'course-a' }));
    await tick();
    const other = { ...(listRow('b1', 1, 2) as object), course_id: 'course-b' };
    const own = { ...(listRow('a1', 1, 5) as object), course_id: 'course-a' };
    http
      .expectOne(req => req.url.includes('/attempts/me'))
      .flush({
        content: [other, own],
        page: 0,
        size: 48,
        total_elements: 2,
        total_pages: 1,
      });
    await tick();
    http
      .expectOne('/api/engine-challenge/courses/course-a/progress?page=0&size=48')
      .flush({ content: [], page: 0, total_pages: 1 });
    http.expectNone(req => req.url.includes('/courses/course-b/'));
    // The technical reads start with a visible grade; this test does not look at them.
    http.match(() => true).forEach(req => req.flush({}));
  });

  it('keeps the grade visible when the technical read fails', async () => {
    await openReady();
    http.expectOne(PRACTICAL('a1', 'correction')).flush({}, { status: 503, statusText: 'Down' });
    http.expectOne(PRACTICAL('a1', 'submission')).flush({
      attempt_id: 'a1',
      files_available: false,
      elapsed_to_submission_ms: 60000,
    });
    await tick();
    expect(text()).toContain('practicalReview.metrics.verdict.PASSED');
    expect(text()).toContain('practicalReview.technical.failed');
    expect(text()).toContain('practicalReview.delivery.elapsed');
    http.expectNone(req => req.url.endsWith('/submission/files'));
  });

  it('renders findings, breakdown, telemetry and a null rubric from the correction', async () => {
    await openReady();
    const request = http.expectOne(PRACTICAL('a1', 'correction'));
    expect(request.request.headers.get('Accept-Language')).toBe('es-AR');
    request.flush(correction());
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    expect(text()).toContain('practicalReview.breakdown.title');
    expect(text()).toContain('practicalReview.telemetry.title');
    expect(text()).toContain('practicalReview.findings.title');
    expect(text()).toContain('practicalReview.rubric.unavailable');
    expect(text()).toContain('practicalReview.technical.evaluatedAt');
  });

  describe('code section', () => {
    const openCode = async (): Promise<void> => {
      await openReady();
      http.expectOne(PRACTICAL('a1', 'correction')).flush(correction());
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
    };

    it('loads the files only when the section is opened', async () => {
      await openReady();
      http.expectOne(PRACTICAL('a1', 'correction')).flush(correction());
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      http.expectNone(PRACTICAL('a1', 'submission/files'));
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http
        .expectOne(PRACTICAL('a1', 'submission/files'))
        .flush({ attempt_id: 'a1', files: [{ path: 'Main.java', content: 'class A {}' }] });
      await tick();
      expect(text()).toContain('practicalReview.code.readOnly');
    });

    for (const [status, key] of [
      [409, 'practicalReview.code.noSubmission'],
      [413, 'practicalReview.code.tooLarge'],
      [503, 'practicalReview.code.serviceDown'],
    ] as const) {
      it(`shows its own message on ${status} and keeps the grade and the feedback`, async () => {
        await openCode();
        http
          .expectOne(PRACTICAL('a1', 'submission/files'))
          .flush({}, { status, statusText: 'Err' });
        await tick();
        expect(text()).toContain(key);
        expect(text()).toContain('practicalReview.metrics.verdict.PASSED');
        expect(text()).toContain('practicalReview.findings.title');
      });
    }
  });

  it('drops the previous attempt and reads the new one when the route changes', async () => {
    await openReady([listRow('a1', 1, 4), listRow('a2', 2, 9)]);
    http.expectOne(PRACTICAL('a1', 'correction')).flush(correction('a1'));
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    http.match(req => req.url.includes('/courses/')).forEach(req => req.flush({ content: [] }));
    await tick();
    expect(text()).toContain('practicalReview.findings.title');

    attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
    await tick();
    expect(text()).not.toContain('practicalReview.findings.title');
    http.expectOne(MOTOR('a2')).flush(motor({ attempt_id: 'a2', attempt_number: 2, score: 9 }));
    await tick();
    // A new result brings its own history and progress reads.
    await answerList([listRow('a1', 1, 4), listRow('a2', 2, 9)]);
    http.expectOne(PRACTICAL('a2', 'correction')).flush(correction('a2'));
    http
      .expectOne(PRACTICAL('a2', 'submission'))
      .flush({ attempt_id: 'a2', files_available: true });
    await tick();
    expect(text()).toContain('practicalReview.findings.title');
    http.expectNone(PRACTICAL('a1', 'correction'));
  });
});
