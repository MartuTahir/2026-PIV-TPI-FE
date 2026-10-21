import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { PracticalReviewPageComponent } from './practical-review-page.component';

const REVIEW = (id: string): string => `/api/engine-challenge/attempts/${id}/review`;
const COUNTED = (node: string): string =>
  `/api/engine-challenge/courses/course/students/me/nodes/${node}/challenges/c1/counted-attempt`;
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

const listRow = (
  id: string,
  number: number,
  effective: number | null,
  status = 'COMPLETED',
): unknown => ({
  challenge_id: 'c1',
  course_id: 'course',
  title: 'Sorting',
  type: 'PRACTICAL',
  detail: {
    attempt_id: id,
    attempt_number: number,
    status,
    score: effective,
    effective_score: effective,
    verdict: status === 'COMPLETED' ? 'PASSED' : null,
    late: false,
  },
});

/** Technical detail of the correction, as Motor composes it inside its review. */
const correction = (): Record<string, unknown> => ({
  status: 'COMPLETED',
  technical_verdict: 'FAILED',
  technical_quality: 0,
  score_max: 100,
  feedback_items: [
    {
      severity: 'ERROR',
      dimension: 'CORRECTNESS',
      message: 'texto del back',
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

/**
 * Motor's composed review of an attempt. Its feedback state follows the result: not corrected,
 * withheld while the grade is hidden, else available with the technical detail.
 */
const review = (
  patch: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => {
  const result = motor(patch);
  const state =
    result['status'] !== 'COMPLETED'
      ? 'NOT_CORRECTED'
      : result['score'] === null || result['verdict'] === null
        ? 'WITHHELD_BY_POLICY'
        : 'AVAILABLE';
  return {
    attempt_id: result['attempt_id'],
    challenge_id: result['challenge_id'],
    correction_id: state === 'AVAILABLE' ? 'corr-1' : null,
    feedback_state: state,
    result,
    correction: state === 'AVAILABLE' ? correction() : null,
    ...overrides,
  };
};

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
    http
      .match('/api/practical-challenge/challenges/c1')
      .forEach(request => request.flush({ id: 'c1', language: 'JAVA' }));
  };

  const open = async (query: Record<string, string> = {}, attemptId = 'a1'): Promise<void> => {
    attemptParam = new BehaviorSubject(convertToParamMap({ attemptId }));
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(spanishSubset('practicalReview.help', 'core.helpHint')),
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ attemptId }),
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
    // The review-mark warning reads the attempt's mark; most attempts have none.
    http
      .match(req => req.url.includes('/review-mark'))
      .forEach(req => req.flush(null, { status: 204, statusText: 'No Content' }));
  };

  /** Opens the page with a visible grade and answers the Motor reads. */
  const openReady = async (
    rows: unknown[] = [],
    body: Record<string, unknown> = review(),
  ): Promise<void> => {
    await open();
    http.expectOne(REVIEW('a1')).flush(body);
    await answerList(rows);
    await tick();
  };

  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('provides three associated panels and preserves the code selection when switching tabs', async () => {
    await openReady();

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('[role="tab"]').length).toBe(3);
    expect(root.querySelectorAll('[role="tabpanel"]:not([hidden])').length).toBe(1);
    for (const tab of root.querySelectorAll('[role="tab"]')) {
      expect(
        root
          .querySelector('#' + tab.getAttribute('aria-controls'))
          ?.getAttribute('aria-labelledby'),
      ).toBe(tab.id);
    }
    const component = fixture.componentInstance;
    component.selectTab('technical');
    await tick();
    http
      .expectOne(PRACTICAL('a1', 'submission/files'))
      .flush({ attempt_id: 'a1', files: [{ path: 'Main.java', content: 'class Main {}' }] });
    await tick();
    const code = root.querySelector('app-submitted-code');
    component.selectTab('summary');
    await tick();
    component.selectTab('technical');
    await tick();
    expect(root.querySelector('app-submitted-code')).toBe(code);
    expect(component.selectedPath()).toBe('Main.java');
    http.expectNone(PRACTICAL('a1', 'submission/files'));
    component.selectTab('review');
    await tick();
    http
      .expectOne(PRACTICAL('a1', 'ai-evaluation'))
      .flush({}, { status: 404, statusText: 'Not found' });
    await tick();
    expect(root.querySelector<HTMLElement>('#student-review-panel-review')?.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>('#student-review-panel-technical')?.hidden).toBe(true);
    component.selectTab('unknown');
    expect(component.activeTab()).toBe('review');
  });

  it('loads AI evaluation on disclosure, retries failures and resets it on another attempt', async () => {
    await openReady();

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: false });
    http.expectNone(PRACTICAL('a1', 'ai-evaluation'));
    fixture.componentInstance.detailsOpen.set(true);
    await tick();
    http
      .expectOne(PRACTICAL('a1', 'ai-evaluation'))
      .flush({}, { status: 503, statusText: 'Unavailable' });
    await tick();
    expect(text()).toContain('practicalReview.aiEvaluation.failed');
    expect(fixture.componentInstance.view()).toBe('ready');
    fixture.componentInstance.aiEvaluation.reload();
    await tick();
    http.expectOne(PRACTICAL('a1', 'ai-evaluation')).flush({
      attempt_id: 'a1',
      course_cohort_id: 'course',
      score: 82,
      dimensions: [
        {
          key: 'clarity',
          label: 'Claridad',
          weight: 100,
          score: 82,
          justification: 'Preguntas precisas',
        },
      ],
    });
    await tick();
    expect(text()).toContain('Preguntas precisas');
    expect(text()).toContain('82 / 100');
    fixture.componentInstance.detailsOpen.set(false);
    await tick();
    fixture.componentInstance.detailsOpen.set(true);
    await tick();
    http.expectNone(PRACTICAL('a1', 'ai-evaluation'));
    attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
    await tick();
    expect(fixture.componentInstance.detailsOpen()).toBe(false);
    expect(text()).not.toContain('Preguntas precisas');
    http
      .expectOne(REVIEW('a2'))
      .flush(review({ attempt_id: 'a2', status: 'IN_PROGRESS', score: null, verdict: null }));
    await answerList();
    http.expectNone(PRACTICAL('a2', 'ai-evaluation'));
  });

  it('does not present a missing or foreign-course evaluation as a zero grade', async () => {
    await openReady();

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: false });
    fixture.componentInstance.detailsOpen.set(true);
    await tick();
    http
      .expectOne(PRACTICAL('a1', 'ai-evaluation'))
      .flush({}, { status: 404, statusText: 'Not found' });
    await tick();
    expect(text()).toContain('practicalReview.aiEvaluation.unavailable');
    expect(fixture.componentInstance.aiEvaluationData()).toBeNull();
    fixture.componentInstance.aiEvaluation.reload();
    await tick();
    http.expectOne(PRACTICAL('a1', 'ai-evaluation')).flush({
      attempt_id: 'a1',
      course_cohort_id: 'foreign-course',
      score: 0,
      dimensions: [],
    });
    await tick();
    expect(fixture.componentInstance.aiEvaluationData()).toBeNull();
  });

  it('places the approved review and grade help beside, not inside, their headings', async () => {
    await openReady();

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const host = fixture.nativeElement as HTMLElement;
    for (const label of ['Ayuda: Qué muestra esta revisión', 'Ayuda: Cómo interpretar tu nota']) {
      const button = host.querySelector<HTMLButtonElement>(
        `app-help-hint button[aria-label="${label}"]`,
      );
      expect(button).not.toBeNull();
      expect(button?.closest('h1, h2, h3, [role="heading"], generic-title')).toBeNull();
      expect(button?.closest('.title-row')?.querySelector('generic-title')).not.toBeNull();
    }
    expect(host.querySelectorAll('app-help-hint')).toHaveLength(4);
    expect(host.querySelector('.head [role="heading"][aria-level="1"]')?.textContent).toContain(
      'practicalReview.title',
    );
    expect(host.querySelector('.head generic-subtitle')?.textContent).toContain(
      'practicalReview.fallbackTitle',
    );
  });

  it('places rubric and AI-use help beside the detail headings, including an unpublished evaluation', async () => {
    await openReady();

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    fixture.componentInstance.detailsOpen.set(true);
    await tick();
    http.expectOne(PRACTICAL('a1', 'ai-evaluation')).flush(null, {
      status: 404,
      statusText: 'Not Found',
    });
    await tick();
    const host = fixture.nativeElement as HTMLElement;
    for (const label of ['Ayuda: Rúbrica técnica', 'Ayuda: Evaluación del uso de IA']) {
      const button = host.querySelector<HTMLButtonElement>(
        `app-help-hint button[aria-label="${label}"]`,
      );
      expect(button).not.toBeNull();
      expect(button?.closest('h1, h2, h3, [role="heading"], generic-title')).toBeNull();
      expect(button?.closest('.title-row')?.querySelector('generic-title')).not.toBeNull();
    }
    expect(host.querySelectorAll('app-help-hint')).toHaveLength(4);
  });

  it('shows only the selected attempt even when the challenge has six attempts', async () => {
    await openReady(
      Array.from({ length: 6 }, (_, index) => listRow(`a${index + 1}`, index + 1, 75)),
    );

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: false });
    await tick();
    const timeline = (fixture.nativeElement as HTMLElement).querySelector('app-attempt-timeline');
    expect(timeline).toBeNull();
    expect(fixture.componentInstance.attemptNumber()).toBe(1);
  });

  it('returns to the same course and challenge when opened from its own history', async () => {
    await open({ challengeId: 'c1', courseId: 'course' });
    http.expectOne(REVIEW('a1')).flush(review({ score: null, verdict: null }));
    await answerList();
    await tick();
    expect(fixture.componentInstance.backUrl()).toBe('/courses/course/my-attempts');
    expect(fixture.componentInstance.backQuery()).toEqual({ challengeId: 'c1' });
  });

  it('ignores a return course that does not own the reviewed attempt', async () => {
    await open({ challengeId: 'c1', courseId: 'other-course' });
    http.expectOne(REVIEW('a1')).flush(review({ score: null, verdict: null }));
    await answerList();
    await tick();
    expect(fixture.componentInstance.backUrl()).toBe('/attempts');
    expect(fixture.componentInstance.backQuery()).toBeNull();
  });

  it('opens with the attempt id alone and takes the challenge from Motor', async () => {
    await open({});
    http.expectOne(REVIEW('a1')).flush(review({ challenge_id: 'c9' }));
    await answerList();
    await tick();
    expect(fixture.componentInstance.challengeId()).toBe('c9');
    expect(fixture.componentInstance.view()).toBe('ready');
    http.match(() => true).forEach(req => req.flush({}));
  });

  it('ignores a challenge id left in the address by an older link', async () => {
    await open({ challengeId: 'stale' });
    http.expectOne(REVIEW('a1')).flush(review());
    await answerList();
    await tick();
    expect(fixture.componentInstance.challengeId()).toBe('c1');
    http.expectNone(req => req.url.includes('/challenges/stale'));
    http.match(() => true).forEach(req => req.flush({}));
  });

  it('rejects attempt ids that are not plain tokens without calling anything', async () => {
    await open({}, '../admin');
    http.expectNone(() => true);
    expect(text()).toContain('practicalReview.states.unavailable.title');
  });

  for (const status of [404, 403]) {
    it(`shows the same "not available" state on ${status} and never calls Practical`, async () => {
      await open();
      http.expectOne(REVIEW('a1')).flush({}, { status, statusText: 'No' });
      await answerList();
      await tick();
      expect(text()).toContain('practicalReview.states.unavailable.title');
      expect(text()).not.toContain('practicalReview.metrics.label');
      http.expectNone(req => req.url.includes('/practical-challenge/'));
    });
  }

  it('does not call Practical while Motor hides the grade', async () => {
    await open();
    http.expectOne(REVIEW('a1')).flush(review({ score: null, verdict: null }));
    await answerList();
    await tick();
    expect(text()).toContain('practicalReview.states.hidden.title');
    http.expectNone(req => req.url.includes('/practical-challenge/'));
  });

  it('does not call Practical for an attempt that is not corrected', async () => {
    await open();
    http.expectOne(REVIEW('a1')).flush(review({ status: 'STARTED', score: null, verdict: null }));
    await answerList();
    await tick();
    expect(text()).toContain('practicalReview.states.notCorrected.title');
    http.expectNone(req => req.url.includes('/practical-challenge/'));
  });

  it('does not present the original score as the effective one when the history fails', async () => {
    await open();
    http.expectOne(REVIEW('a1')).flush(review({ attempt_number: 2, score: 8 }));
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
    http.expectOne(REVIEW('a1')).flush(review({ attempt_number: 2, score: 8 }));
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
    http.expectOne(REVIEW('a1')).flush(review({ course_id: 'course-a' }));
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

  it('keeps the grade visible when Practical is temporarily unavailable', async () => {
    await openReady(
      [],
      review({}, { feedback_state: 'TEMPORARILY_UNAVAILABLE', correction: null }),
    );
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

  it('reads the review from Motor in the interface language', async () => {
    await open();
    const request = http.expectOne(REVIEW('a1'));
    expect(request.request.headers.get('Accept-Language')).toBe('es-AR');
    request.flush(review());
    await answerList();
    await tick();
    http.expectNone(PRACTICAL('a1', 'correction'));
    http.match(() => true).forEach(req => req.flush({}));
  });

  it('renders findings, breakdown, telemetry and a null rubric from the correction', async () => {
    await openReady();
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

      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
    };

    it('loads the files only when the section is opened', async () => {
      await openReady();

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

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    http.match(req => req.url.includes('/courses/')).forEach(req => req.flush({ content: [] }));
    await tick();
    expect(text()).toContain('practicalReview.findings.title');

    attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
    await tick();
    expect(text()).not.toContain('practicalReview.findings.title');
    http.expectOne(REVIEW('a2')).flush(review({ attempt_id: 'a2', attempt_number: 2, score: 9 }));
    await tick();
    // A new result brings its own history and progress reads.
    await answerList([listRow('a1', 1, 4), listRow('a2', 2, 9)]);

    http
      .expectOne(PRACTICAL('a2', 'submission'))
      .flush({ attempt_id: 'a2', files_available: true });
    await tick();
    expect(text()).toContain('practicalReview.findings.title');
    http.expectNone(PRACTICAL('a1', 'correction'));

    attemptParam.next(convertToParamMap({ attemptId: 'a1' }));
    await tick();
    expect(fixture.componentInstance.current()?.attemptId).toBe('a1');
    expect(text()).toContain('practicalReview.findings.title');
    http
      .expectOne(PRACTICAL('a1', 'review-mark'))
      .flush(null, { status: 204, statusText: 'No Content' });
    http.expectNone(() => true);
  });

  it('shows selected grade and verdict without duplicate counted grades or nested disclosures', async () => {
    await openReady([listRow('a1', 1, 75), listRow('a2', 2, 60)]);

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const host = fixture.nativeElement as HTMLElement;
    const summary = host.querySelector('app-review-metrics');
    expect(
      Array.from(summary?.querySelectorAll('[data-metric]') ?? []).map(node =>
        node.getAttribute('data-metric'),
      ),
    ).toEqual(['attempt', 'verdict']);
    const disclosures = Array.from(
      host.querySelectorAll<HTMLDetailsElement>('generic-disclosure details'),
    );
    expect(disclosures).toHaveLength(0);
    expect(host.querySelector('generic-stat')).not.toBeNull();
    expect(host.querySelector('[data-metric="counted"]')).toBeNull();
    expect(host.querySelector('app-attempt-timeline')).toBeNull();
    http.expectNone(PRACTICAL('a1', 'submission/files'));
  });

  it('lets the student select a pending attempt without retaining the previous correction', async () => {
    const rows = [listRow('a1', 1, 75), listRow('a2', 2, null, 'EVALUATING')];
    await openReady(rows);

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: false });
    await tick();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-attempt-timeline')).toBeNull();

    attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
    await tick();
    expect(text()).not.toContain('practicalReview.findings.title');
    expect(host.querySelector('app-review-metrics')).toBeNull();
    http.expectOne(REVIEW('a2')).flush(
      review({
        attempt_id: 'a2',
        attempt_number: 2,
        status: 'EVALUATING',
        score: null,
        verdict: null,
      }),
    );
    await answerList(rows);
    await tick();
    expect(fixture.componentInstance.view()).toBe('notCorrected');
    expect(text()).toContain('practicalReview.states.notCorrected.title');
    expect(host.querySelector('app-attempt-timeline')).toBeNull();
    expect(fixture.componentInstance.attemptNumber()).toBe(2);
    http.expectNone(PRACTICAL('a2', 'correction'));
    http.expectNone(PRACTICAL('a2', 'submission'));
  });

  /** Answers every read still open, including the ones a reload starts again. */
  const drain = async (): Promise<void> => {
    for (let round = 0; round < 4; round++) {
      http.match(() => true).forEach(req => req.flush({}));
      await tick();
    }
  };

  describe('feedback state from Motor', () => {
    it('lets the student retry the technical feedback when Practical was unavailable', async () => {
      await openReady(
        [],
        review({}, { feedback_state: 'TEMPORARILY_UNAVAILABLE', correction: null }),
      );
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: false });
      await tick();
      expect(text()).toContain('practicalReview.technical.failed');
      fixture.componentInstance.reloadCorrection();
      await tick();
      http.expectOne(REVIEW('a1')).flush(review());
      await tick();
      expect(text()).not.toContain('practicalReview.technical.failed');
      expect(text()).toContain('practicalReview.findings.title');
      await drain();
    });

    it('says there is no technical feedback for an attempt without a correction reference', async () => {
      await openReady(
        [],
        review({}, { feedback_state: 'NO_HISTORICAL_REFERENCE', correction: null }),
      );
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: false });
      await tick();
      expect(text()).toContain('practicalReview.technical.unavailable');
      expect(text()).not.toContain('practicalReview.technical.failed');
      expect(text()).toContain('practicalReview.metrics.verdict.PASSED');
    });

    it('keeps the hidden state while Motor withholds the grade and its feedback', async () => {
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ score: null, verdict: null }));
      await answerList();
      await tick();
      expect(fixture.componentInstance.feedbackState()).toBe('WITHHELD_BY_POLICY');
      expect(fixture.componentInstance.correctionData()).toBeUndefined();
      expect(text()).toContain('practicalReview.states.hidden.title');
    });

    it('shows the technical quality of the correction, not the academic grade', async () => {
      const body = review({ score: 40 });
      (body['correction'] as Record<string, unknown>)['technical_quality'] = 95;
      await openReady([], body);
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: false });
      await tick();
      expect(fixture.componentInstance.quality()).toBe(95);
      expect(fixture.componentInstance.current()?.score).toBe(40);
      await drain();
    });

    it('renders a JavaScript breakdown with dimensions that do not apply', async () => {
      const body = review();
      (body['correction'] as Record<string, unknown>)['dimensions'] = [
        {
          dimension: 'CORRECTNESS',
          state: 'COMPLETED',
          sub_score: 80,
          weight: 100,
          contribution: 80,
        },
        {
          dimension: 'PERFORMANCE',
          state: 'NOT_APPLICABLE',
          sub_score: null,
          weight: 0,
          contribution: null,
        },
        {
          dimension: 'COMPLEXITY',
          state: 'NOT_APPLICABLE',
          sub_score: null,
          weight: 0,
          contribution: null,
        },
        {
          dimension: 'STYLE',
          state: 'NOT_APPLICABLE',
          sub_score: null,
          weight: 0,
          contribution: null,
        },
      ];
      await openReady([], body);
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: false });
      await tick();
      expect(fixture.componentInstance.dimensions()).toHaveLength(4);
      expect(text()).toContain('practicalReview.breakdown.title');
      await drain();
    });
  });

  describe('attempt that counts for the node', () => {
    it('does not ask for the counted attempt of an attempt opened without a node', async () => {
      await openReady();
      http.expectNone(req => req.url.includes('/counted-attempt'));
      await drain();
    });

    it('marks the reviewed attempt as the one that counts for its node', async () => {
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ node_id: 'n1' }));
      await tick();
      http.expectOne(COUNTED('n1')).flush({
        state: 'COUNTED',
        counted_attempt_id: 'a1',
        counted_score: 8,
        counted_attempt_rule: 'BEST',
        attempts_used: 1,
        attempts_left: 2,
      });
      await answerList();
      await tick();
      expect(fixture.componentInstance.counted()?.isThisAttempt).toBe(true);
      const card = (fixture.nativeElement as HTMLElement).querySelector('app-counted-attempt-card');
      expect(card?.textContent).toContain('practicalReview.countedAttempt.thisOne');
      expect(card?.textContent).toContain('practicalReview.countedAttempt.rules.BEST');
      await drain();
    });

    it('links to the attempt that counts when it is another one', async () => {
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ node_id: 'n1' }));
      await tick();
      http.expectOne(COUNTED('n1')).flush({
        state: 'COUNTED',
        counted_attempt_id: 'a3',
        counted_attempt_rule: 'LAST',
        attempts_used: 3,
        attempts_left: 0,
      });
      await answerList();
      await tick();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.textContent).toContain('practicalReview.countedAttempt.another');
      expect(host.querySelector('[data-testid="counted-attempt-link"]')?.getAttribute('href')).toBe(
        '/attempts/a3/review',
      );
      await drain();
    });

    it('takes the attempts left from the node rather than from the course progress', async () => {
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ node_id: 'n1' }));
      await tick();
      http.expectOne(COUNTED('n1')).flush({
        state: 'COUNTED',
        counted_attempt_id: 'a1',
        attempts_used: 2,
        attempts_left: 1,
      });
      await tick();
      http
        .match(req => req.url.includes('/attempts/me'))
        .forEach(req => req.flush({ content: [], page: 0, total_pages: 1 }));
      await tick();
      http
        .match(req => req.url.includes('/progress'))
        .forEach(req =>
          req.flush({
            content: [{ challenge_id: 'c1', attempts_used: 2, attempts_left: 5 }],
            page: 0,
            total_pages: 1,
          }),
        );
      await tick();
      expect(fixture.componentInstance.attemptsLeft()).toBe(1);
      await drain();
    });

    it('says nothing about the counted attempt while the node has none yet', async () => {
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ node_id: 'n1' }));
      await tick();
      http
        .expectOne(COUNTED('n1'))
        .flush({ state: 'PENDING_CORRECTION', attempts_used: 1, attempts_left: 2 });
      await answerList();
      await tick();
      expect(fixture.componentInstance.counted()).toBeNull();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-testid="counted-attempt"]'),
      ).toBeNull();
      await drain();
    });

    it('keeps the review when the counted attempt read fails', async () => {
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ node_id: 'n1' }));
      await tick();
      http.expectOne(COUNTED('n1')).flush({}, { status: 503, statusText: 'Down' });
      await answerList();
      await tick();
      expect(fixture.componentInstance.view()).toBe('ready');
      expect(fixture.componentInstance.counted()).toBeNull();
      await drain();
    });
  });
});
