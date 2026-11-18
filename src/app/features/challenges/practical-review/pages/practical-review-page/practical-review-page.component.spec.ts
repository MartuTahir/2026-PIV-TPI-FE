import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject, Observable, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CoursesService } from '../../../../courses/data-access/courses.service';
import { PendingCorrectionQueue } from '../../../../courses/data-access/pending-correction-queue';
import {
  PendingCorrection,
  PendingCorrectionsService,
} from '../../../../courses/data-access/pending-corrections.service';
import { provideFakeI18n, spanishSubset } from '../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { MeResponse } from '../../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../../core/services/token-store.service';

import {
  problemBody,
  problemJsonInterceptor,
} from '../../../practical-challenges/data-access/problem-json.testing';
import { EvidencePanelPageComponent } from '../../../practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component';
import { ResultBreakdownComponent } from '../../ui/result-breakdown/result-breakdown.component';
import { ResultOutcomeComponent } from '../../ui/result-outcome/result-outcome.component';
import { GradingFeedbackComponent } from '../../ui/grading-feedback/grading-feedback.component';
import { ReviewBarComponent } from '../../ui/review-bar/review-bar.component';
import { CODE_TOKENIZER } from '../../ui/submission-code-viewer/submission-code-viewer.component';
import {
  BreadcrumbService,
  ParentCrumb,
} from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { PracticalReviewPageComponent } from './practical-review-page.component';

const REVIEW = (id: string): string => `/api/engine-challenge/attempts/${id}/review`;
const COUNTED = (node: string): string =>
  `/api/engine-challenge/courses/course/students/me/nodes/${node}/challenges/c1/counted-attempt`;
const PRACTICAL = (id: string, tail: string): string =>
  `/api/practical-challenge/attempts/${id}/${tail}`;
const STUDENT_REVIEWS = '/api/practical-challenge/assessment/attempts/a1/code-reviews/published';
const TEACHER_REVIEWS = '/api/practical-challenge/assessment/attempts/a1/code-reviews';

const diffBody = (): Record<string, unknown> => ({
  attempt_id: 'a1',
  base_sha: 'a'.repeat(40),
  submitted_sha: 'b'.repeat(40),
  truncated: false,
  files: [
    {
      path: 'Main.java',
      previous_path: null,
      status: 'MODIFIED',
      additions: 1,
      deletions: 1,
      patch: '@@ -1 +1 @@\n-class Main {}\n+class Main { int x; }',
    },
  ],
});

/** The teacher reads the history and the progress of the student who owns the attempt. */
const TEACHER_HISTORY =
  '/api/engine-challenge/challenges/c1/attempts?courseId=course&studentId=student-1';
const TEACHER_PROGRESS =
  '/api/engine-challenge/courses/course/progress?studentId=student-1&page=0&size=48';

const motor = (patch: Record<string, unknown> = {}): Record<string, unknown> => ({
  attempt_id: 'a1',
  challenge_id: 'c1',
  course_id: 'course',
  student_id: 'student-1',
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

/** Motor's authoritative life outcome for a graded attempt. */
const LIFE_OUTCOME = (id: string): string => `/api/engine-challenge/attempts/${id}/life-outcome`;
const LIFE_OUTCOME_SUFFIX = '/life-outcome';
const ECONOMIC_BREAKDOWN = (id: string): string =>
  `/api/engine-challenge/attempts/${id}/economic-breakdown`;
const ECONOMIC_BREAKDOWN_SUFFIX = '/economic-breakdown';

describe('PracticalReviewPageComponent', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PracticalReviewPageComponent>;
  let attemptParam: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  /** What Practical answers for the challenge; a test may give it a title. */
  let challengeBody: Record<string, unknown> = { id: 'c1', language: 'JAVA' };
  let challengeFailure: { status: number; statusText: string } | undefined;
  let deferChallenge = false;

  /** What Motor answers for `/attempts/{id}/life-outcome`; tests may defer or override it. */
  let lifeOutcomeBody: Record<string, unknown> | null = null;
  let lifeOutcomeFailure: { status: number; statusText: string } | undefined;
  let deferLifeOutcome = false;

  /** What Motor answers for `/attempts/{id}/economic-breakdown`; defaults to DISABLED for legacy specs. */
  let economicBreakdownBody: Record<string, unknown> | null = null;
  let economicBreakdownFailure: { status: number; statusText: string } | undefined;
  let deferEconomicBreakdown = false;

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /** Lets effects and resources run; never waits for a pending HTTP request. */
  const settle = async (): Promise<void> => {
    if (vi.isFakeTimers()) {
      await Promise.resolve();
      return;
    }
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  };

  const tick = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await settle();
    }
    fixture.detectChanges();
    if (!deferEconomicBreakdown) {
      const pendingBreakdown = http.match(
        req =>
          req.url.startsWith('/api/engine-challenge/attempts/') &&
          req.url.endsWith(ECONOMIC_BREAKDOWN_SUFFIX),
      );
      if (pendingBreakdown.length > 0) {
        pendingBreakdown.forEach(request => {
          const match = /\/attempts\/([^/]+)\/economic-breakdown$/.exec(request.request.url);
          const id = match?.[1] ?? 'a1';
          const revision = fixture?.componentInstance?.expectedResultRevision() ?? 1;
          request.flush(
            economicBreakdownBody ?? {
              attempt_id: id,
              source: 'DISABLED',
              result_revision: revision,
              settlement_status: null,
              reversed: null,
              lives: null,
              coins: null,
              items: null,
              account_now: null,
            },
            economicBreakdownFailure,
          );
        });
        for (let round = 0; round < 3; round++) {
          fixture.detectChanges();
          await settle();
        }
        fixture.detectChanges();
      }
    }
    if (!deferLifeOutcome) {
      const pendingLife = http.match(
        req =>
          req.url.startsWith('/api/engine-challenge/attempts/') &&
          req.url.endsWith(LIFE_OUTCOME_SUFFIX),
      );
      if (pendingLife.length > 0) {
        pendingLife.forEach(request => {
          const match = /\/attempts\/([^/]+)\/life-outcome$/.exec(request.request.url);
          const id = match?.[1] ?? 'a1';
          const revision = fixture?.componentInstance?.expectedResultRevision() ?? 1;
          request.flush(
            lifeOutcomeBody ?? {
              attempt_id: id,
              status: 'CONFIRMED_NO_LOSS',
              life_delta: 0,
              reason: 'NO_HOLD',
              result_revision: revision,
              confirmed_at: '2026-10-09T12:00:00Z',
            },
            lifeOutcomeFailure,
          );
        });
        for (let round = 0; round < 3; round++) {
          fixture.detectChanges();
          await settle();
        }
        fixture.detectChanges();
      }
    }
    if (!deferChallenge) {
      http
        .match('/api/practical-challenge/challenges/c1')
        .forEach(request => request.flush(challengeBody, challengeFailure));
    }
  };

  const open = async (
    query: Record<string, string> = {},
    data: Record<string, unknown> = {},
    attemptId = 'a1',
  ): Promise<void> => {
    attemptParam = new BehaviorSubject(convertToParamMap({ attemptId }));
    TestBed.configureTestingModule({
      providers: [
        provideSystemSettingsTesting(),
        {
          provide: CODE_TOKENIZER,
          useValue: (): Promise<() => never[][]> => Promise.resolve(() => []),
        },
        provideFakeI18n(
          spanishSubset(
            'practicalReview.help',
            'core.helpHint',
            'practicalReview.gradingFeedback',
            'practicalReview.aiUsageFeedback',
            'practicalReview.refactoring',
            'challengeVariants',
            'navbar.items',
            'courses.routes.grades',
            'courses.submissions.queue',
            'myAttempts',
          ),
        ),
        {
          provide: CoursesService,
          useValue: {
            getCohortById: (): Observable<{ id: string; courseBaseName: string }> =>
              of({ id: 'cohort-1', courseBaseName: 'Programación IV' }),
          },
        },
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor, problemJsonInterceptor])),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ attemptId }),
              queryParamMap: convertToParamMap(query),
              data,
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
      .match(
        req =>
          req.url.includes('/courses/') &&
          !req.url.endsWith(LIFE_OUTCOME_SUFFIX) &&
          !req.url.endsWith('/accounts/me/items') &&
          !req.url.endsWith('/accounts/me/items-movements'),
      )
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
    const firstRow = fixture.componentInstance.breakdown()?.rows[0];
    if (firstRow) fixture.componentInstance.syncSelectedCriterion(firstRow.id);
    await tick();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('app-result-outcome .row-toggle')
      ?.click();
    await tick();
  };

  afterEach(() => {
    vi.useRealTimers();
    http
      .match(req => /\/accounting\/courses\/[^/]+\/accounts\/me$/.test(req.url))
      .forEach(req => req.cancelled || req.flush({ currentLives: 3 }));
    // The student section asks for its feedback once the details open; tests that do not care get a 404.
    http
      .match(req => req.url.endsWith('/ai-usage-feedback'))
      .forEach(req => req.cancelled || req.flush({}, { status: 404, statusText: 'Not Found' }));
    http
      .match(req => req.url.endsWith(ECONOMIC_BREAKDOWN_SUFFIX))
      .forEach(
        req =>
          req.cancelled ||
          req.flush({
            attempt_id: 'a1',
            source: 'DISABLED',
            result_revision: 1,
            settlement_status: null,
            reversed: null,
            lives: null,
            coins: null,
            items: null,
            account_now: null,
          }),
      );
    http
      .match(req => req.url.endsWith(LIFE_OUTCOME_SUFFIX))
      .forEach(
        req =>
          req.cancelled ||
          req.flush({
            attempt_id: 'a1',
            status: 'CONFIRMED_NO_LOSS',
            life_delta: 0,
            reason: null,
            result_revision: 1,
            confirmed_at: '2026-10-09T12:00:00Z',
          }),
      );
    http
      .match(req => req.url === PRACTICAL('a1', 'submission/files'))
      .forEach(req => req.cancelled || req.flush({ attempt_id: 'a1', files: [] }));
    // The teacher's summary shows the student's lives, read from the student's course account.
    http
      .match(req =>
        /^\/api\/accounting\/courses\/[^/]+\/accounts\/(?!me(\/|$))[^/]+$/.test(req.url),
      )
      .forEach(req => req.cancelled || req.flush({ currentLives: 3, maxLives: 5 }));
    try {
      http.verify({ ignoreCancelled: true });
    } finally {
      TestBed.resetTestingModule();
      challengeBody = { id: 'c1', language: 'JAVA' };
      challengeFailure = undefined;
      deferChallenge = false;
      lifeOutcomeBody = null;
      lifeOutcomeFailure = undefined;
      deferLifeOutcome = false;
      economicBreakdownBody = null;
      economicBreakdownFailure = undefined;
      deferEconomicBreakdown = false;
    }
  });

  const DELIVERED = { submitted_at: '2026-10-09T10:00:00Z' };

  /** The teacher route: the same page, with the cohort the tracking was opened for. */
  const openTeacher = async (patch: Record<string, unknown> = DELIVERED): Promise<void> => {
    await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
    http.expectOne(REVIEW('a1')).flush(review(patch));
    await answerTeacherReads();
    await tick();
  };

  /** Answers the history and the progress of the student, the only reads of the list. */
  const answerTeacherReads = async (rows: unknown[] = []): Promise<void> => {
    await tick();
    http.expectOne(TEACHER_HISTORY).flush(rows);
    http.expectOne(TEACHER_PROGRESS).flush({ content: [], page: 0, total_pages: 1 });
    await tick();
  };

  const tabLabels = (): string[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[role="tab"]')).map(
      tab => tab.textContent?.trim() ?? '',
    );

  /** The evidence summary of the attempt, which names the student and the cohort. */
  const summaryBody = (): Record<string, unknown> => ({
    attemptId: 'a1',
    studentId: 'student-1',
    courseCohortId: 'cohort-1',
    chainVerdict: 'OK',
    sessions: [],
    gaps: [],
    flags: [],
    capturers: [],
    confidenceCounts: {},
    anchors: [],
  });

  const answerSummary = async (): Promise<void> => {
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(summaryBody());
    await tick();
  };

  /** Answers the cohort lookup that names the student. */
  const answerName = async (content: unknown[] = []): Promise<void> => {
    http
      .expectOne(req => req.url.includes('/participants'))
      .flush({ page: 0, totalPages: 1, content });
    await tick();
  };

  /** Answers the Practical reads of a delivered attempt. */
  const answerDelivery = async (): Promise<void> => {
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
  };

  describe('teacher mode', () => {
    it('shows which key graded from the Practical correction', async () => {
      await openTeacher({
        ...DELIVERED,
        criteria: [
          { criterion_id: 'quality', label: 'Quality', source: 'NON_DETERMINISTIC', score: 80 },
        ],
      });
      await answerDelivery();
      await answerSummary();
      await answerName();
      http.expectOne(PRACTICAL('a1', 'correction')).flush({
        attempt_id: 'a1',
        status: 'COMPLETED',
        graded_with: { credential_scope: 'PERSONAL', model_id: 'gpt-x', fallback_reason: null },
      });
      await tick();

      expect(fixture.componentInstance.gradedWith()).toEqual({
        credentialScope: 'PERSONAL',
        modelId: 'gpt-x',
        fallbackReason: null,
      });
    });

    it('does not read the Practical correction when no criterion was graded by the AI', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();

      http.expectNone(PRACTICAL('a1', 'correction'));
      expect(fixture.componentInstance.gradedWith()).toBeNull();
    });

    it('shows four tabs and embeds the evidence panel of the attempt only when Telemetría opens', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();

      expect(tabLabels()).toEqual([
        'practicalReview.teacher.tabs.summary.title',
        'practicalReview.teacher.tabs.review.title',
        'practicalReview.teacher.tabs.delivery.title',
        'practicalReview.teacher.tabs.telemetry.title',
      ]);
      expect(fixture.debugElement.query(By.directive(EvidencePanelPageComponent))).toBeNull();

      fixture.componentInstance.selectTab('telemetry');
      await tick();

      const embedded = fixture.debugElement.query(By.directive(EvidencePanelPageComponent));
      expect(embedded).not.toBeNull();
      const page = embedded.componentInstance as EvidencePanelPageComponent;
      expect(page.intentoId()).toBe('a1');
      expect(page.embedded()).toBe(true);
      // The embedded panel's own reads are covered by its spec; only those are left unanswered.
      http.match(req => req.url.includes('/evidence/') || req.url.includes('/participants'));
    });

    it('shows only the grade and the telemetry when the attempt has no delivery', async () => {
      await openTeacher({ status: 'IN_PROGRESS', score: null, verdict: null, submitted_at: null });
      await answerSummary();
      await answerName();

      expect(tabLabels()).toEqual([
        'practicalReview.teacher.tabs.summary.title',
        'practicalReview.teacher.tabs.telemetry.title',
      ]);
      expect(text()).toContain('evidencePanel.summary.studentUnavailable');
    });

    it.each(['SUBMITTED', 'EVALUATING', 'PENDING_MANUAL', 'COMPLETED'])(
      'lets the teacher inspect a %s delivery without a visible grade',
      async status => {
        await openTeacher({ ...DELIVERED, status, score: null, verdict: null });
        await answerDelivery();
        await answerSummary();
        await answerName();

        fixture.componentInstance.selectTab('technical');
        await tick();
        http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
        http.expectOne(TEACHER_REVIEWS).flush({ published: [], draft: null });
        http
          .expectOne('/api/practical-challenge/assessment/attempts/a1/regrades')
          .flush({ regrades: [] });
        http
          .expectOne('/api/practical-challenge/assessment/attempts/a1/grade-adjustments')
          .flush({ adjustments: [] });
        await tick();

        const root = fixture.nativeElement as HTMLElement;
        const panel = root.querySelector<HTMLElement>('#student-review-panel-technical')!;
        expect(panel.hidden).toBe(false);
        expect(panel.querySelector('app-submission-code-viewer')).not.toBeNull();
        expect(panel.textContent).toContain('Main.java');
        expect(panel.querySelector('generic-empty-state')).toBeNull();
        expect(fixture.componentInstance.current()?.score).toBeNull();
      },
    );

    it.each(['technical', 'review'])(
      'falls back to the summary when the requested %s tab has no delivery',
      async tab => {
        await open({ cohortId: 'cohort-1', tab }, { reviewMode: 'teacher' });
        http
          .expectOne(REVIEW('a1'))
          .flush(review({ status: 'STARTED', score: null, verdict: null, submitted_at: null }));
        await answerTeacherReads();
        await answerSummary();
        await answerName();

        expect(fixture.componentInstance.activeTab()).toBe('summary');
        const root = fixture.nativeElement as HTMLElement;
        const summary = root.querySelector<HTMLElement>('#student-review-panel-summary')!;
        expect(summary.hidden).toBe(false);
        expect(root.querySelector('#student-review-panel-technical')).toBeNull();
        http.expectNone(req => req.url.includes('/practical-challenge/'));
      },
    );

    it('preserves a valid selected tab when the attempt finishes loading', async () => {
      await open({ tab: 'technical' }, { reviewMode: 'teacher' });
      fixture.componentInstance.selectTab('telemetry');
      http
        .expectOne(REVIEW('a1'))
        .flush(review({ status: 'STARTED', score: null, verdict: null, submitted_at: null }));
      await answerTeacherReads();
      await answerSummary();
      await answerName();

      expect(fixture.componentInstance.activeTab()).toBe('telemetry');
      http.match(req => req.url.includes('/evidence/') || req.url.includes('/participants'));
    });

    it('shows no name and no unavailable text while the name is still loading', async () => {
      await openTeacher();
      await answerDelivery();

      expect(fixture.componentInstance.studentNameLoading()).toBe(true);
      expect(text()).not.toContain('evidencePanel.summary.studentUnavailable');

      await answerSummary();
      expect(fixture.componentInstance.studentNameLoading()).toBe(true);
      expect(text()).not.toContain('evidencePanel.summary.studentUnavailable');

      await answerName([{ userId: 'student-1', fullName: 'Ana Pérez' }]);
      expect(fixture.componentInstance.studentNameLoading()).toBe(false);
      expect(text()).toContain('Ana Pérez');
    });

    it('shows the unavailable text when the evidence summary cannot be read', async () => {
      await openTeacher();
      await answerDelivery();
      http
        .expectOne(req => req.url.endsWith('/evidence/summary'))
        .flush({}, { status: 403, statusText: 'Forbidden' });
      await tick();

      expect(fixture.componentInstance.studentNameLoading()).toBe(false);
      expect(text()).toContain('evidencePanel.summary.studentUnavailable');
    });

    it('shows the student name of the attempt when the cohort resolves it', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName([{ userId: 'student-1', fullName: 'Ana Pérez' }]);

      expect(fixture.componentInstance.studentName()).toBe('Ana Pérez');
      expect(text()).toContain('Ana Pérez');
      expect(text()).not.toContain('evidencePanel.summary.studentUnavailable');
    });

    it('falls back to the unavailable-name text when the cohort has no such student', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();

      expect(fixture.componentInstance.studentName()).toBeNull();
      expect(text()).toContain('evidencePanel.summary.studentUnavailable');
    });

    it('falls back to the unavailable-name text when the lookup fails', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      http
        .expectOne(req => req.url.includes('/participants'))
        .flush({}, { status: 500, statusText: 'Server Error' });
      await tick();

      expect(fixture.componentInstance.studentName()).toBeNull();
      expect(text()).toContain('evidencePanel.summary.studentUnavailable');
    });

    it('goes back to the tracking of the challenge in its cohort, with no names in the URL', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();

      expect(fixture.componentInstance.backUrl()).toBe('/challenges/c1/tracking');
      expect(fixture.componentInstance.backQuery()).toEqual({ cohortId: 'cohort-1' });
    });

    it('goes back to the student breakdown when it was opened from there', async () => {
      await open(
        { challengeId: 'c1', cohortId: 'cohort-1', studentId: 'student-1' },
        { reviewMode: 'teacher' },
      );
      http.expectOne(REVIEW('a1')).flush(review(DELIVERED));
      await answerTeacherReads();
      await answerDelivery();
      await answerSummary();
      await answerName();

      const component = fixture.componentInstance;
      expect(component.backUrl()).toBe('/courses/cohort-1/grades');
      expect(component.backQuery()).toEqual({ studentId: 'student-1', challengeId: 'c1' });
      expect(component.backLabelKey()).toBe('courses.grades.breakdown.backToStudent');
    });

    it('opens the delivery tab when the address asks for it', async () => {
      await open(
        { challengeId: 'c1', cohortId: 'cohort-1', tab: 'technical' },
        { reviewMode: 'teacher' },
      );
      const component = fixture.componentInstance;
      expect(component.activeTab()).toBe('technical');
      expect(component.codeOpen()).toBe(true);
      expect(component.telemetryOpen()).toBe(false);
      http
        .match(() => true)
        .forEach(req => req.flush(null, { status: 404, statusText: 'Not found' }));
      await tick();
      http
        .match(() => true)
        .forEach(req => req.flush(null, { status: 404, statusText: 'Not found' }));
    });

    it('ignores a tab the teacher route does not have', async () => {
      await open(
        { challengeId: 'c1', cohortId: 'cohort-1', tab: 'unknown' },
        { reviewMode: 'teacher' },
      );
      expect(fixture.componentInstance.activeTab()).toBe('summary');
      http
        .match(() => true)
        .forEach(req => req.flush(null, { status: 404, statusText: 'Not found' }));
      await tick();
      http
        .match(() => true)
        .forEach(req => req.flush(null, { status: 404, statusText: 'Not found' }));
    });

    it('names the page with the challenge title, which the teacher history does not carry', async () => {
      challengeBody = { id: 'c1', language: 'JAVA', title: 'Árbol binario' };
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();

      expect(fixture.componentInstance.title()).toBe('Árbol binario');
    });

    describe('variant of the attempt', () => {
      const poolRow = (id: string): Record<string, unknown> => ({
        id,
        challenge_id: 'c1',
        provisioning_status: 'READY',
        creation_datetime: '2026-10-01T10:00:00Z',
      });
      const openVariantAttempt = async (variantId: string): Promise<void> => {
        challengeBody = { id: 'c1', language: 'JAVA', title: 'Árbol binario' };
        await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
        http.expectOne(REVIEW('a1')).flush(review({ variant_id: variantId }));
        await tick();
      };

      it('names the variant in the header by its number in the pool of the base', async () => {
        await openVariantAttempt('c1-variant-2');
        http
          .expectOne(req => req.url.endsWith('/challenges/c1/variants'))
          .flush([poolRow('c1'), poolRow('c1-variant-1'), poolRow('c1-variant-2')]);
        await answerTeacherReads();
        await answerDelivery();
        await answerSummary();
        await answerName();
        await tick();

        expect(fixture.componentInstance.variantHeader()).toBe(
          'Desafío Árbol binario · Variante 2',
        );
      });

      it('names the variant by its short id when the pool cannot be read', async () => {
        await openVariantAttempt('b7f3c2d9-4e5a');
        http
          .expectOne(req => req.url.endsWith('/challenges/c1/variants'))
          .flush({}, { status: 403, statusText: 'Forbidden' });
        await answerTeacherReads();
        await answerDelivery();
        await answerSummary();
        await answerName();
        await tick();

        expect(fixture.componentInstance.variantHeader()).toBe(
          'Desafío Árbol binario · Variante b7f3c2d9',
        );
      });
    });

    it('reads the history and the progress of the student, never the own lists or the mark', async () => {
      await openTeacher();

      http.expectNone(
        req =>
          req.url.includes('/attempts/me') ||
          req.url.includes('/review-mark') ||
          (req.url.includes('/progress') && !req.url.includes('studentId=')),
      );
      await answerDelivery();
      await answerSummary();
      await answerName();
    });

    it('shows consumed reserved item effects without reading the teacher inventory', async () => {
      await openTeacher({
        ...DELIVERED,
        reserved_items: [
          { item_instance_id: 'xp-1', item_effect: 'BOOST_XP' },
          { item_instance_id: 'coin-1', item_effect: 'BOOST_COINS' },
          { item_instance_id: 'shield-1', item_effect: 'ABSORB_FAILURE' },
        ],
        consumed_item_ids: ['xp-1', 'coin-1'],
        experience_breakdown: {
          total_awarded: 100,
          rows: [],
          modifiers: [
            { type: 'ITEM_XP_BOOST', effect: 'BOOST_XP', multiplier: 2, bonus_xp: 20 },
            {
              type: 'ITEM_COINS_BOOST',
              effect: 'BOOST_COINS',
              multiplier: 3,
              bonus_xp: 0,
              bonus_coins: 30,
            },
          ],
        },
      });
      expect(fixture.componentInstance.consumedItems()?.map(item => item.id)).toEqual([
        'xp-1',
        'coin-1',
      ]);
      expect(fixture.componentInstance.consumedItems()?.map(item => item.art.kind)).toEqual([
        'xp-boost',
        'coins-boost',
      ]);
      const boosts = fixture.componentInstance
        .summaryXpBar()
        .boosts.filter(boost => boost.kind === 'item');
      expect(fixture.componentInstance.summaryConsumedItems()?.map(item => item.name)).toEqual(
        boosts.map(boost => boost.name),
      );
      // Only the student's lives are read; the teacher's own inventory and movements never are.
      http.expectNone(req => req.url.includes('/accounting/') && req.url.includes('/accounts/me'));
      await answerDelivery();
      await answerSummary();
      await answerName();
    });

    it('requests no history and no progress when the result names no student', async () => {
      await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
      http.expectOne(REVIEW('a1')).flush(review({ student_id: null }));
      await tick();

      http.expectNone(
        req =>
          req.url.includes('/engine-challenge/challenges/c1/attempts') ||
          req.url.includes('/engine-challenge/courses/'),
      );
      expect(fixture.componentInstance.list()).toBeNull();
      await answerDelivery();
      await answerSummary();
      await answerName();
    });
  });

  it('keeps the student tabs and no telemetry for the student route', async () => {
    await openReady();
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('[role="tab"]').length).toBe(3);
    expect(root.querySelector('app-evidence-panel-page')).toBeNull();
  });

  it('renders every consumed item using Motor effects and inventory icon choices', async () => {
    await openReady(
      [],
      review({
        reserved_items: [
          { item_instance_id: 'xp-1', item_effect: 'BOOST_XP' },
          { item_instance_id: 'coin-1', item_effect: 'BOOST_COINS' },
        ],
        consumed_item_ids: ['xp-1', 'coin-1', 'unknown-1'],
      }),
    );
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    expect(fixture.componentInstance.current()?.consumedItemIds).toEqual([
      'xp-1',
      'coin-1',
      'unknown-1',
    ]);
    fixture.componentInstance.consumedItems();
    await tick();
    http
      .expectOne(req => req.url === '/api/accounting/courses/course/accounts/me/items-movements')
      .flush({
        content: ['xp-1', 'coin-1', 'unknown-1'].map((id, index) => ({
          id: 'move-' + index,
          item_instance_id: id,
          item_name: id === 'coin-1' ? 'Golden boost' : id,
          item_type: id === 'xp-1' ? 'BOOST_XP' : id === 'coin-1' ? 'BOOST_COINS' : 'UNKNOWN',
          movement_type: 'RESOLVED',
          charge_spent: true,
          remaining_uses_after: 0,
          max_charges: 1,
          challenge_id: 'a1',
          order_id: 'order',
          created_datetime: '2026-01-01',
        })),
        page: 0,
        size: 100,
        total_elements: 3,
        total_pages: 1,
      });
    http.expectOne('/api/accounting/courses/course/accounts/me/items').flush({
      items: [
        {
          item_instance_id: 'coin-1',
          item_name: 'Golden boost',
          item_type: 'BOOST_COINS',
          icon_shape: 2,
          icon_variant: 'azure',
          status: 'CONSUMED',
          created_datetime: '2026-01-01',
        },
      ],
    });
    await tick();
    const items = fixture.componentInstance.consumedItems();
    expect(items?.map(item => item.id)).toEqual(['xp-1', 'coin-1', 'unknown-1']);
    expect(items?.[0].art.kind).toBe('xp-boost');
    expect(items?.[1].name).toBe('Golden boost');
    expect(items?.[1].art).toMatchObject({ kind: 'coins-boost', tier: 2, variant: 'azure' });
    expect(items?.[2].art.kind).toBe('chest');
  });

  it('shows the result and verdict together without a card overlay', async () => {
    await openReady();
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const root = fixture.nativeElement as HTMLElement;
    const card = root.querySelector('.summary-card');
    expect(card?.querySelector('.summary-heading h3')).not.toBeNull();
    expect(card?.querySelector('.summary-heading .summary-status')).not.toBeNull();
    expect(card?.querySelector('.summary-heading .summary-verdict')).not.toBeNull();
    expect(card?.querySelector('.summary-review-action')).toBeNull();
    expect(card?.querySelector('.summary-action-hint')).toBeNull();
  });

  it('shows negative net coins with U+2212, zero as noCoins, and null as notConfirmed', async () => {
    const coinsText = (): string | undefined =>
      (fixture.nativeElement as HTMLElement)
        .querySelector('.earned-coins')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();

    await openReady([], review({ coins: -5 }));
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    expect(fixture.componentInstance.earnedCoins()).toBe('−5');
    expect(coinsText()).toContain('−5');
    expect(coinsText()).toContain('attemptResult.attempt.earned.coinsUnit');
  });

  it('shows zero coins as noCoins and null coins as notConfirmed', async () => {
    const coinsText = (): string | undefined =>
      (fixture.nativeElement as HTMLElement)
        .querySelector('.earned-coins')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();

    await openReady([], review({ coins: 0 }));
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    expect(fixture.componentInstance.earnedCoins()).toBeNull();
    expect(coinsText()).toContain('attemptResult.attempt.earned.noCoins');
  });

  it('shows null coins as notConfirmed', async () => {
    const coinsText = (): string | undefined =>
      (fixture.nativeElement as HTMLElement)
        .querySelector('.earned-coins')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();

    await openReady([], review({ coins: null }));
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    expect(fixture.componentInstance.earnedCoins()).toBeNull();
    expect(coinsText()).toContain('attemptResult.reward.notConfirmed');
  });

  it('routes the summary review and delivery buttons to their matching tabs', async () => {
    await openReady();
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const select = vi.spyOn(fixture.componentInstance, 'selectTab').mockReturnValue(undefined);
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.tab-actions button',
      ),
    );
    expect(buttons).toHaveLength(2);
    buttons[0].click();
    buttons[1].click();
    expect(select.mock.calls.map(([id]) => id)).toEqual(['review', 'technical']);
  });

  it('shows the theoretical no-XP message when no XP was awarded', async () => {
    await openReady([], review({ experience: 0 }));
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const card = (fixture.nativeElement as HTMLElement).querySelector('.summary-card');
    expect(card?.textContent).toContain('attemptResult.attempt.earned.noXp');
    expect(card?.querySelector('app-result-summary')).toBeNull();
  });

  it('shows confirmed XP in the summary when a failed attempt has no XP bar', async () => {
    await openReady([], review({ verdict: 'FAILED', experience: 20 }));
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const summary = (fixture.nativeElement as HTMLElement).querySelector('.summary-earned');
    expect(summary?.textContent).toContain('+20 XP');
  });

  it('reads the own attempt list, the progress without a student and the mark in student mode', async () => {
    await open();
    http.expectOne(REVIEW('a1')).flush(review());
    await tick();
    http
      .expectOne(req => req.url.includes('/attempts/me?page=0'))
      .flush({ content: [], page: 0, size: 48, total_elements: 0, total_pages: 1 });
    http
      .expectOne('/api/engine-challenge/courses/course/progress?page=0&size=48')
      .flush({ content: [], page: 0, total_pages: 1 });
    http
      .expectOne(req => req.url.endsWith('/review-mark'))
      .flush(null, { status: 204, statusText: 'No Content' });
    await tick();
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
  });

  it('never reads the evidence summary or the student name in student mode', async () => {
    await openReady();

    expect(fixture.componentInstance.studentName()).toBeNull();
    expect(
      http.match(req => req.url.includes('/evidence/summary') || req.url.includes('/participants')),
    ).toHaveLength(0);
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
  });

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
    http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
    http.expectOne(STUDENT_REVIEWS).flush({ published: [] });
    await tick();
    const code = root.querySelector('app-submission-code-viewer');
    expect(code).not.toBeNull();
    component.selectTab('summary');
    await tick();
    component.selectTab('technical');
    await tick();
    expect(root.querySelector('app-submission-code-viewer')).toBe(code);
    http.expectNone(PRACTICAL('a1', 'submission/diff'));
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

  describe('how the student used the AI', () => {
    const feedbackBody = (patch: Record<string, unknown> = {}): Record<string, unknown> => ({
      attempt_id: 'a1',
      available: true,
      profile_version: 'aiu-v1',
      summary: {
        prompts_total: 6,
        turns_total: 4,
        own_code_ratio: 0.4,
        verified_changes_ratio: 0.17,
      },
      feedback: [
        { code: 'GAVE_CONTEXT', kind: 'STRENGTH', params: {} },
        { code: 'ASKED_FOR_FULL_SOLUTION', kind: 'IMPROVE', params: { count: 4, total: 6 } },
      ],
      ...patch,
    });

    const openDetails = async (): Promise<void> => {
      await openReady();
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: false });
      fixture.componentInstance.detailsOpen.set(true);
      await tick();
      http
        .expectOne(PRACTICAL('a1', 'ai-evaluation'))
        .flush({}, { status: 404, statusText: 'Not found' });
    };

    it('shows the student a separate section that says it does not change the grade', async () => {
      await openDetails();
      http.expectOne(PRACTICAL('a1', 'ai-usage-feedback')).flush(feedbackBody());
      await tick();

      const section = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="ai-usage-feedback"]',
      );
      expect(section).not.toBeNull();
      expect(section?.querySelector('p.muted')).toBeNull();
      expect(section?.querySelector('app-ai-usage-feedback')).not.toBeNull();
      // Same heading pattern as the AI-use evaluation above it: a title with its help hint.
      const title = section?.querySelector('generic-title#ai-usage-feedback-title');
      expect(title?.textContent).toContain('Cómo usaste la IA');
      const helpButton = section?.querySelector<HTMLButtonElement>(
        '.title-row app-help-hint button',
      );
      expect(helpButton).not.toBeNull();
      helpButton?.click();
      fixture.detectChanges();
      expect(document.body.textContent).toContain('No cambia tu nota');
      expect(section?.classList.contains('subsection')).toBe(true);
      expect(section?.closest('section[aria-labelledby="ai-evaluation-title"]')).toBeNull();
    });

    it('tells the AI usage verdict and hides it without feedback', async () => {
      await openDetails();
      http.expectOne(PRACTICAL('a1', 'ai-usage-feedback')).flush(feedbackBody());
      await tick();
      fixture.componentInstance.selectTab('summary');
      await tick();

      expect(fixture.componentInstance.aiUsageVerdict()).toBe('improve');
    });

    it('says good use when there are more strengths than improvements', async () => {
      await openDetails();
      http.expectOne(PRACTICAL('a1', 'ai-usage-feedback')).flush(
        feedbackBody({
          feedback: [
            { code: 'GAVE_CONTEXT', kind: 'STRENGTH', params: {} },
            { code: 'PLANNED_FIRST', kind: 'STRENGTH', params: {} },
            { code: 'HIT_LIMITS', kind: 'IMPROVE', params: {} },
          ],
        }),
      );
      await tick();
      expect(fixture.componentInstance.aiUsageVerdict()).toBe('good');
    });

    it('says none when the attempt had no AI', async () => {
      await openDetails();
      http
        .expectOne(PRACTICAL('a1', 'ai-usage-feedback'))
        .flush(feedbackBody({ feedback: [{ code: 'NO_AI_USED', kind: 'NOTE', params: {} }] }));
      await tick();
      expect(fixture.componentInstance.aiUsageVerdict()).toBe('none');
    });

    it('hides the verdict when Practical answers 404', async () => {
      await openDetails();
      http
        .expectOne(PRACTICAL('a1', 'ai-usage-feedback'))
        .flush({}, { status: 404, statusText: 'Not found' });
      await tick();
      expect(fixture.componentInstance.aiUsageVerdict()).toBeNull();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-testid="result-ai-usage"]'),
      ).toBeNull();
    });

    it('hides the section when Practical answers 404 (open attempt or not the owner)', async () => {
      await openDetails();
      http
        .expectOne(PRACTICAL('a1', 'ai-usage-feedback'))
        .flush({}, { status: 404, statusText: 'Not found' });
      await tick();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-testid="ai-usage-feedback"]'),
      ).toBeNull();
      expect(text()).not.toContain('Cómo usaste la IA');
    });

    it('hides the section when the feedback is not available and there is no AI note', async () => {
      await openDetails();
      http
        .expectOne(PRACTICAL('a1', 'ai-usage-feedback'))
        .flush(feedbackBody({ available: false, feedback: [] }));
      await tick();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-testid="ai-usage-feedback"]'),
      ).toBeNull();
    });

    it('offers a retry when the read fails for another reason', async () => {
      await openDetails();
      http
        .expectOne(PRACTICAL('a1', 'ai-usage-feedback'))
        .flush({}, { status: 503, statusText: 'Unavailable' });
      await tick();

      expect(text()).toContain('No se pudo cargar cómo usaste la IA');
    });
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

  it('places the review help beside, not inside, its heading', async () => {
    await openReady();

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const host = fixture.nativeElement as HTMLElement;
    for (const label of ['Ayuda: Qué muestra esta revisión']) {
      const button = host.querySelector<HTMLButtonElement>(
        `app-help-hint button[aria-label="${label}"]`,
      );
      expect(button).not.toBeNull();
      expect(button?.closest('h1, h2, h3, [role="heading"], generic-title')).toBeNull();
      expect(button?.closest('.title-row')?.querySelector('generic-title')).not.toBeNull();
    }
    expect(host.querySelectorAll('app-help-hint').length).toBe(4);
    expect(host.querySelectorAll('.tab-intro p').length).toBe(0);
    expect(host.querySelectorAll('.tab-intro app-help-hint button').length).toBe(1);
    expect(host.querySelector('.head [role="heading"][aria-level="1"]')?.textContent).toContain(
      'practicalReview.title',
    );
    expect(host.querySelector('.head generic-subtitle')?.textContent).toContain(
      'practicalReview.fallbackTitle',
    );
  });

  it('places the AI-use help beside its heading, including an unpublished evaluation', async () => {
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
    for (const label of ['Ayuda: Evaluación del uso de IA']) {
      const button = host.querySelector<HTMLButtonElement>(
        `app-help-hint button[aria-label="${label}"]`,
      );
      expect(button).not.toBeNull();
      expect(button?.closest('h1, h2, h3, [role="heading"], generic-title')).toBeNull();
    }
    expect(host.querySelectorAll('app-help-hint').length).toBe(4);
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
    expect(fixture.componentInstance.backUrl()).toBe('/courses/course/progress/attempts');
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
    await open({}, {}, '../admin');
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

  it.each([
    [404, 'attempt-not-found'],
    [403, 'attempt-ownership-forbidden'],
  ])('shows "not available" for a problem+json %i of the Motor (%s)', async (status, slug) => {
    await open();
    http.expectOne(REVIEW('a1')).flush(problemBody(status, slug), { status, statusText: 'No' });
    await answerList();
    await tick();
    expect(text()).toContain('practicalReview.states.unavailable.title');
    expect(text()).not.toContain('practicalReview.states.error.title');
  });

  it.each(['PENDING_MANUAL', 'COMPLETED'])(
    'does not expose an ungraded %s delivery on the student route',
    async status => {
      await open({ tab: 'technical' });
      http
        .expectOne(REVIEW('a1'))
        .flush(review({ ...DELIVERED, status, score: null, verdict: null }));
      await answerList();
      await tick();

      const root = fixture.nativeElement as HTMLElement;
      expect(fixture.componentInstance.canInspectSubmission()).toBe(false);
      expect(root.querySelector('app-submission-code-viewer')).toBeNull();
      http.expectNone(req => req.url.includes('/practical-challenge/'));
    },
  );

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

  it('tells the student the life the graded attempt cost when Motor confirms CONFIRMED_LOSS', async () => {
    lifeOutcomeBody = {
      attempt_id: 'a1',
      status: 'CONFIRMED_LOSS',
      life_delta: -1,
      reason: 'ATTEMPT_FAILED',
      result_revision: 1,
      confirmed_at: '2026-10-09T12:00:00Z',
    };
    await openReady([], review({ verdict: 'FAILED', score: 3 }));

    expect(text()).toContain('attemptRewards.lifeLost');
    http.match(() => true).forEach(req => req.flush({}));
  });

  it('tells that the attempt cost no life only when Motor confirms CONFIRMED_NO_LOSS', async () => {
    await openReady();

    expect(text()).toContain('attemptRewards.lifeKept');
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
    expect(text()).toContain('practicalReview.outcome.verdict.passed');
    // The student is told in the breakdown; the technical block is for the teacher.
    expect(text()).toContain('practicalReview.breakdown.failed');
    expect(text()).not.toContain('practicalReview.technical.failed');
    expect(text()).toContain('practicalReview.delivery.elapsed');
    http.expectNone(req => /\/submission\/(diff|files)$/.test(req.url));
  });

  it('keeps the commit version out of the student view, date and elapsed stay (UUID-017)', async () => {
    await openReady();
    http.expectOne(PRACTICAL('a1', 'submission')).flush({
      attempt_id: 'a1',
      files_available: false,
      elapsed_to_submission_ms: 60000,
      submitted_sha: 'b'.repeat(40),
    });
    await tick();
    // The delivery block lives in the technical panel; opening it directly keeps the code
    // viewer (and its reads) closed.
    fixture.componentInstance.activeTab.set('technical');
    await tick();

    expect(text()).toContain('practicalReview.delivery.elapsed');
    expect(text()).not.toContain('practicalReview.delivery.version');
    http.expectNone(req => /\/submission\/(diff|files)$/.test(req.url));
  });

  it('shows the commit version to the teacher, who audits the delivery (UUID-017)', async () => {
    await openTeacher();
    http.expectOne(PRACTICAL('a1', 'submission')).flush({
      attempt_id: 'a1',
      files_available: false,
      elapsed_to_submission_ms: 60000,
      submitted_sha: 'b'.repeat(40),
    });
    await tick();
    fixture.componentInstance.activeTab.set('technical');
    await answerSummary();
    await answerName();

    expect(text()).toContain('practicalReview.delivery.version');
    expect(text()).toContain('bbbbbbb');
    http.expectNone(req => /\/submission\/(diff|files)$/.test(req.url));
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

  it('renders findings, breakdown and telemetry from the correction, without the rubric', async () => {
    await openReady();
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    expect(text()).toContain('practicalReview.outcome.eyebrow');
    expect(text()).toContain('practicalReview.telemetry.title');
    expect(text()).toContain('practicalReview.resultBreakdown.found');
    expect(text()).not.toContain('practicalReview.rubric.title');
    // The table already shows the result, so the technical block adds nothing and is not drawn.
    expect(text()).not.toContain('practicalReview.technical.title');
    expect(text()).not.toContain('practicalReview.technical.evaluatedAt');
  });

  it('shows the provisional badge while an AI item is pending', async () => {
    await openReady(
      [],
      review(
        { criteria: [{ criterion_id: 'design', label: 'Design', score: 80 }] },
        {
          correction: {
            ...correction(),
            grading_plan: {
              provisional: true,
              items: [
                { item_id: 'design', source: 'DETERMINISTIC' },
                { item_id: 'quality', source: 'NON_DETERMINISTIC', ai_pending: true },
              ],
            },
          },
        },
      ),
    );
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();

    expect(fixture.componentInstance.breakdown()?.provisional).toBe(true);
    expect(text()).toContain('practicalReview.provisional.badge');
  });

  it('keeps the legacy text of the correction out of the student view', async () => {
    await openReady(
      [],
      review(
        {},
        { correction: { ...correction(), feedback: ['Texto legado.'], feedback_items: [] } },
      ),
    );
    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();

    expect(fixture.componentInstance.breakdown()).not.toBeNull();
    expect(fixture.componentInstance.showTechnical()).toBe(true);
    expect(text()).not.toContain('Texto legado.');
    expect((fixture.nativeElement as HTMLElement).querySelector('#technical-title')).toBeNull();
  });

  it('never tells a run that only lacks hidden tests that it failed to compile', async () => {
    const noHiddenTests = {
      ...correction(),
      status: 'NO_COMPILE',
      technical_quality: null,
      feedback_items: [],
      dimensions: [
        {
          dimension: 'CORRECTNESS',
          state: 'COMPLETED',
          sub_score: 0,
          weight: 100,
          contribution: 0,
          evidence: {
            components: [
              {
                component_id: 'api',
                status: 'COMPLETED',
                compilation_status: 'NO_HIDDEN_TESTS',
                compilation_reason: 'no_hidden_tests',
                earned: 0,
                max: 0,
              },
              {
                component_id: 'web',
                status: 'COMPLETED',
                compilation_status: 'NO_HIDDEN_TESTS',
                compilation_reason: 'no_hidden_tests',
                earned: 0,
                max: 0,
              },
            ],
          },
        },
      ],
    };
    await openReady([], review({}, { correction: noHiddenTests }));
    await answerDelivery();

    expect(fixture.componentInstance.technical()).toBe('notScored');
    expect(text()).not.toContain('practicalReview.technical.notScored');
    expect(text()).toContain('practicalReview.resultBreakdown.components.state.doesNotScore');
    expect(text()).not.toContain('practicalReview.technical.noCompile');
    expect(text()).not.toContain('practicalReview.metrics.quality.noCompile');
    expect(text()).not.toContain('practicalReview.resultBreakdown.components.state.failedCompile');
  });

  for (const namedCriteria of [false, true]) {
    it(`keeps residual findings out of the student view with ${namedCriteria ? 'named criteria' : 'dimension rows'}`, async () => {
      const criteria = namedCriteria
        ? [{ criterion_id: 'design', label: 'Design', score: 80 }]
        : [];
      await openReady(
        [],
        review(
          { criteria },
          {
            correction: {
              ...correction(),
              feedback_items: [
                { severity: 'ERROR', dimension: null, message: 'General diagnostic' },
                {
                  severity: 'WARNING',
                  dimension: 'CORRECTNESS',
                  message: 'Correctness diagnostic',
                },
              ],
            },
          },
        ),
      );
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      const host = fixture.nativeElement as HTMLElement;
      // The findings list is not part of the student view any more.
      expect(host.querySelector('app-findings-list')).toBeNull();
      expect(host.textContent).not.toContain('General diagnostic');
      if (!namedCriteria) {
        expect(host.querySelector('app-result-breakdown')?.textContent).toContain(
          'Correctness diagnostic',
        );
      }
    });
  }

  it('deduplicates findings across feedback_items and evidence.issues and hides CASE_FAILED items already in failed_cases', async () => {
    await openReady(
      [],
      review(
        {},
        {
          correction: {
            ...correction(),
            feedback_items: [
              {
                source: 'CASE',
                category: 'CASE_FAILED',
                severity: 'ERROR',
                dimension: 'CORRECTNESS',
                message: 'No pasó el caso «A».',
                code: 'PRACTICAL_FEEDBACK_CASE_FAILED',
                params: { case_name: 'A' },
              },
              {
                source: 'CASE',
                category: 'CASE_FAILED',
                severity: 'ERROR',
                dimension: 'CORRECTNESS',
                message: 'No pasó el caso «B».',
                code: 'PRACTICAL_FEEDBACK_CASE_FAILED',
                params: { case_name: 'B' },
              },
              {
                source: 'CASE',
                category: 'BUG_FIX',
                severity: 'ERROR',
                dimension: 'CORRECTNESS',
                message: 'Todavía no arreglaste el bug.',
                code: 'PRACTICAL_FEEDBACK_BUG_NOT_FIXED',
                params: { fixed: 0, required: 2 },
              },
            ],
            dimensions: [
              {
                dimension: 'CORRECTNESS',
                state: 'COMPLETED',
                sub_score: 50,
                weight: 100,
                contribution: 50,
                evidence: {
                  tests_passed: 6,
                  tests_total: 8,
                  failed_cases: ['A', 'B'],
                  issues: [
                    {
                      source: 'CASE',
                      category: 'CASE_FAILED',
                      severity: 'ERROR',
                      dimension: 'CORRECTNESS',
                      case_name: 'A',
                      message_key: 'feedback.case_failed',
                      message_args: ['A'],
                      message: 'No pasó el caso «A».',
                      code: 'PRACTICAL_FEEDBACK_CASE_FAILED',
                      params: { case_name: 'A' },
                    },
                    {
                      source: 'CASE',
                      category: 'CASE_FAILED',
                      severity: 'ERROR',
                      dimension: 'CORRECTNESS',
                      case_name: 'B',
                      message_key: 'feedback.case_failed',
                      message_args: ['B'],
                      message: 'No pasó el caso «B».',
                      code: 'PRACTICAL_FEEDBACK_CASE_FAILED',
                      params: { case_name: 'B' },
                    },
                    {
                      source: 'CASE',
                      category: 'BUG_FIX',
                      severity: 'ERROR',
                      dimension: 'CORRECTNESS',
                      message_key: 'feedback.bug_not_fixed',
                      message_args: [0, 2],
                      message: 'Todavía no arreglaste el bug.',
                      code: 'PRACTICAL_FEEDBACK_BUG_NOT_FIXED',
                      params: { required: 2, fixed: 0 },
                    },
                  ],
                },
              },
            ],
          },
        },
      ),
    );
    await answerDelivery();

    const correctnessRow = fixture.componentInstance
      .breakdown()
      ?.rows.find(row => row.id === 'CORRECTNESS');
    expect(correctnessRow?.findings.map(finding => finding.code)).toEqual([
      'PRACTICAL_FEEDBACK_BUG_NOT_FIXED',
    ]);
    expect(fixture.componentInstance.remainingFindings()).toEqual([]);
    expect(fixture.componentInstance.showTechnical()).toBe(false);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-findings-list')).toBeNull();
    const breakdownText = host.querySelector('app-result-breakdown')?.textContent ?? '';
    expect(breakdownText).toContain('Todavía no arreglaste el bug.');
    expect(breakdownText).not.toContain('No pasó el caso «A».');
    expect(breakdownText).not.toContain('No pasó el caso «B».');
  });

  it('shows the refactoring evidence read from Practical to the teacher', async () => {
    challengeBody = { id: 'c1', language: 'JAVA', type: 'REFACTORING' };
    await openTeacher();
    await answerDelivery();
    await answerSummary();
    await answerName();
    await tick();
    http.expectOne(PRACTICAL('a1', 'corrections/corr-1')).flush({
      attempt_id: 'a1',
      status: 'COMPLETED',
      refactoring: {
        behavior: { preserved: true, tests_passed: 8, tests_total: 8 },
        maintainability: {
          baseline: {
            complexity_score: 40,
            style_score: 60,
            cyclomatic_complexity: 12,
            max_nesting_depth: 4,
          },
          submitted: {
            complexity_score: 50,
            style_score: 58,
            cyclomatic_complexity: 9,
            max_nesting_depth: 3,
          },
          delta: { complexity_improvement_pct: 25, style_regression_pct: 3.33 },
          thresholds: { min_complexity_improvement_pct: 10, max_style_regression_pct: 5 },
          improved: true,
        },
        policy_version: 1,
        tests_sha: 'abcdef1234567890',
      },
    });
    await tick();
    expect(text()).toContain('Corrección de refactoring');
    expect(text()).toContain('Preservado');
    expect(text()).toContain('Cumple la política');
    expect(text()).toContain('8 de 8');
    expect(text()).toContain('abcdef1');
  });

  it('falls back to the latest Practical correction when Motor returns no correction id', async () => {
    challengeBody = { id: 'c1', language: 'JAVA', type: 'REFACTORING' };
    await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
    http.expectOne(REVIEW('a1')).flush(review(DELIVERED, { correction_id: null }));
    await answerTeacherReads();
    await tick();
    await answerDelivery();
    await answerSummary();
    await answerName();
    await tick();

    http.expectNone(PRACTICAL('a1', 'corrections/corr-1'));
    http.expectOne(PRACTICAL('a1', 'correction')).flush({
      attempt_id: 'a1',
      status: 'COMPLETED',
      refactoring: {
        behavior: { preserved: true, tests_passed: 8, tests_total: 8 },
        maintainability: { improved: true },
        policy_version: 1,
        tests_sha: 'abcdef1234567890',
      },
    });
    await tick();

    expect(text()).toContain('Corrección de refactoring');
    expect(text()).toContain('Preservado');
  });

  it('falls back to the latest Practical correction when the correction id is not readable', async () => {
    challengeBody = { id: 'c1', language: 'JAVA', type: 'REFACTORING' };
    await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
    http.expectOne(REVIEW('a1')).flush(review(DELIVERED));
    await answerTeacherReads();
    await tick();
    await answerDelivery();
    await answerSummary();
    await answerName();
    await tick();

    http
      .expectOne(PRACTICAL('a1', 'corrections/corr-1'))
      .flush({ title: 'not found' }, { status: 404, statusText: 'Not Found' });
    await tick();
    http.expectOne(PRACTICAL('a1', 'correction')).flush({
      attempt_id: 'a1',
      status: 'COMPLETED',
      refactoring: {
        behavior: { preserved: false, tests_passed: 7, tests_total: 8 },
        maintainability: { improved: false },
        policy_version: 1,
        tests_sha: 'abcdef1234567890',
      },
    });
    await tick();

    expect(text()).toContain('No preservado');
    expect(text()).toContain('No cumple la política');
  });

  it('shows no evidence instead of a retry when the correction is not available', async () => {
    challengeBody = { id: 'c1', language: 'JAVA', type: 'REFACTORING' };
    await openTeacher();
    await answerDelivery();
    await answerSummary();
    await answerName();
    await tick();
    http
      .expectOne(PRACTICAL('a1', 'corrections/corr-1'))
      .flush({ title: 'not found' }, { status: 404, statusText: 'Not Found' });
    await tick();
    http
      .expectOne(PRACTICAL('a1', 'correction'))
      .flush({ title: 'not found' }, { status: 404, statusText: 'Not Found' });
    await tick();

    expect(text()).toContain('Esta correcci\u00f3n no incluye la comparaci\u00f3n de refactoring.');
    expect(text()).not.toContain('No pudimos cargar la correcci\u00f3n de refactoring');
    await drain();
  });

  it('reloads the refactoring correction when the result is refreshed', async () => {
    challengeBody = { id: 'c1', language: 'JAVA', type: 'REFACTORING' };
    await openTeacher();
    await answerDelivery();
    await answerSummary();
    await answerName();
    await tick();
    http.expectOne(PRACTICAL('a1', 'corrections/corr-1')).flush({
      attempt_id: 'a1',
      status: 'COMPLETED',
      refactoring: {
        behavior: { preserved: true, tests_passed: 8, tests_total: 8 },
        maintainability: { improved: true },
        policy_version: 1,
        tests_sha: 'abcdef1234567890',
      },
    });
    await tick();

    fixture.componentInstance.reloadCorrection();
    await tick();
    http.expectOne(REVIEW('a1')).flush(review(DELIVERED));
    await tick();
    for (let round = 0; round < 2; round++) {
      http
        .match(PRACTICAL('a1', 'corrections/corr-1'))
        .filter(request => !request.cancelled)
        .forEach(request =>
          request.flush({
            attempt_id: 'a1',
            status: 'COMPLETED',
            refactoring: {
              behavior: { preserved: false, tests_passed: 7, tests_total: 8 },
              maintainability: { improved: false },
              policy_version: 1,
              tests_sha: 'abcdef1234567890',
            },
          }),
        );
      await tick();
    }
    await drain();

    expect(text()).toContain('No preservado');
  });

  it('does not read the refactoring correction for another challenge type', async () => {
    await openTeacher();
    await answerDelivery();
    await answerSummary();
    await answerName();
    await tick();
    http.expectNone(PRACTICAL('a1', 'corrections/corr-1'));
  });

  describe('code review', () => {
    const REVIEWS = '/api/practical-challenge/assessment/attempts/a1/code-reviews';

    it('reads the published rounds from the student route, never the teacher one', async () => {
      await openReady();
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      http.expectNone(STUDENT_REVIEWS);
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      http.expectNone(REVIEWS);
      http.expectOne(STUDENT_REVIEWS).flush({
        published: [{ summary: null, published_at: '2026-10-20T12:00:00Z', comments: [] }],
      });
      await tick();

      expect(fixture.componentInstance.reviewList()?.draft).toBeUndefined();
      expect(fixture.componentInstance.reviewList()?.published).toHaveLength(1);
    });

    it('shows the student a round published with only a summary', async () => {
      await openReady();
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      http.expectOne(STUDENT_REVIEWS).flush({
        published: [
          {
            summary: 'Buen trabajo, revisá los nombres.',
            published_at: '2026-10-20T12:00:00Z',
            comments: [],
          },
        ],
      });
      await tick();

      const summary = (fixture.nativeElement as HTMLElement).querySelector('.round-summary');
      expect(summary?.textContent).toContain('Buen trabajo, revisá los nombres.');
    });

    it('keeps the code readable when the student cannot read the comments', async () => {
      await openReady();
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      http.expectOne(STUDENT_REVIEWS).flush(null, { status: 404, statusText: 'Not Found' });
      await tick();

      expect(fixture.componentInstance.reviewList()).toBeNull();
      expect(fixture.componentInstance.diff.value()).toBeDefined();
    });

    const REGRADES = '/api/practical-challenge/assessment/attempts/a1/regrades';
    const GRADES = '/api/practical-challenge/assessment/attempts/a1/grade-adjustments';
    const PUBLISH = `${REVIEWS}/draft/publish`;
    const gradesBody = (revision = 1, quality: number | null = null): Record<string, unknown> => ({
      attempt_id: 'a1',
      current_revision: revision,
      current_quality: quality,
      adjustments: [],
    });
    const STAMP = '2026-10-20T10:00:00Z';

    /** A published round; `suggestion` is what the teacher proposes for line 1, or null for none. */
    const round = (suggestion: string | null): Record<string, unknown> => ({
      review_id: 'r1',
      submission_sha: 'b'.repeat(40),
      reviewer_id: 'teacher-1',
      state: 'PUBLISHED',
      summary: null,
      created_at: STAMP,
      updated_at: STAMP,
      published_at: STAMP,
      comments: [
        {
          comment_id: 'c1',
          path: 'Main.java',
          start_line: 1,
          end_line: 1,
          body: 'Falta el punto y coma.',
          suggestion,
          created_at: STAMP,
          updated_at: STAMP,
        },
      ],
    });

    const regradeBody = (
      status: string,
      patch: Record<string, unknown> = {},
    ): Record<string, unknown> => ({
      regrade_id: 'g1',
      attempt_id: 'a1',
      code_review_id: 'r1',
      base_correction_id: 'k1',
      submitted_sha: 'b'.repeat(40),
      applied_comment_ids: ['c1'],
      regrade_snapshot_sha: null,
      status,
      quality: null,
      verdict: null,
      error_reason: null,
      requested_at: STAMP,
      completed_at: null,
      ...patch,
    });

    /** Opens the teacher's code and answers the review, the re-corrections and the diff. */
    const openTeacherCode = async (
      published: unknown[],
      regrades: unknown[] = [],
    ): Promise<void> => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(REVIEWS).flush({ published, draft: null });
      http.expectOne(REGRADES).flush({ regrades });
      http.expectOne(GRADES).flush(gradesBody());
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      await tick();
    };

    it('reads the code review and the re-corrections for the teacher once the code is open', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      http.expectNone(REVIEWS);
      http.expectNone(REGRADES);

      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(REGRADES).flush({ regrades: [] });
      http.expectOne(GRADES).flush(gradesBody());
      http.expectOne(REVIEWS).flush({ published: [], draft: null });
      await tick();
      expect(fixture.componentInstance.reviewList()).toEqual({ published: [], draft: null });
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      http.expectNone(STUDENT_REVIEWS);
      await tick();
    });

    it('offers the re-grade only when the last published round has a suggestion', async () => {
      await openTeacherCode([round(null)]);

      expect(fixture.componentInstance.regradeRound()).toBeNull();
    });

    it('re-grades the last published round and shows the pending result', async () => {
      await openTeacherCode([round('return total;')]);
      expect(fixture.componentInstance.regradeRound()?.reviewId).toBe('r1');

      fixture.componentInstance.requestRegrade();
      const post = http.expectOne(REGRADES);
      expect(post.request.method).toBe('POST');
      expect(post.request.body).toEqual({ code_review_id: 'r1' });
      post.flush(regradeBody('PENDING'), { status: 202, statusText: 'Accepted' });
      await tick();
      http.expectOne(REGRADES).flush({ regrades: [regradeBody('PENDING')] });
      await tick();

      expect(fixture.componentInstance.latestRegrade()?.status).toBe('PENDING');
      expect(fixture.componentInstance.reviewBusy()).toBe(false);
    });

    it('keeps re-grading the round with suggestions after a newer round without any', async () => {
      const gradeOnly = { ...round(null), review_id: 'r2', comments: [] };
      await openTeacherCode(
        [gradeOnly, round('return total;')],
        [regradeBody('COMPLETED', { quality: 80 })],
      );

      expect(fixture.componentInstance.regradeRound()?.reviewId).toBe('r1');
      expect(fixture.componentInstance.regradeOffered()).toBe(true);
      expect(fixture.componentInstance.latestRegrade()?.status).toBe('COMPLETED');

      fixture.componentInstance.requestRegrade();
      const post = http.expectOne(REGRADES);
      expect(post.request.body).toEqual({ code_review_id: 'r1' });
      post.flush(regradeBody('PENDING'), { status: 202, statusText: 'Accepted' });
      await tick();
      http.expectOne(REGRADES).flush({ regrades: [regradeBody('PENDING')] });
      await tick();
    });

    it('shows only the re-correction of the last published round', async () => {
      await openTeacherCode(
        [round('return total;')],
        [regradeBody('COMPLETED', { code_review_id: 'older-round', quality: 50 })],
      );

      expect(fixture.componentInstance.latestRegrade()).toBeNull();
    });

    it('asks again every few seconds while the re-correction is pending, and stops after it', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      await openTeacherCode([round('return total;')], [regradeBody('PENDING')]);

      vi.advanceTimersByTime(5000);
      await tick();
      http.expectOne(REGRADES).flush({
        regrades: [regradeBody('COMPLETED', { quality: '72.50', verdict: 'NOT_PASSED' })],
      });
      await tick();
      expect(fixture.componentInstance.latestRegrade()?.status).toBe('COMPLETED');

      vi.advanceTimersByTime(15000);
      await tick();
      http.expectNone(REGRADES);
    });

    it('keeps asking while the last known state is pending, even if one read fails', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      await openTeacherCode([round('return total;')], [regradeBody('PENDING')]);

      vi.advanceTimersByTime(5000);
      await tick();
      http.expectOne(REGRADES).flush(null, { status: 502, statusText: 'Bad Gateway' });
      await tick();
      expect(fixture.componentInstance.latestRegrade()?.status).toBe('PENDING');

      vi.advanceTimersByTime(5000);
      await tick();
      http.expectOne(REGRADES).flush({ regrades: [regradeBody('COMPLETED', { quality: 80 })] });
      await tick();
      expect(fixture.componentInstance.latestRegrade()?.status).toBe('COMPLETED');
    });

    it('does not run a timer while nothing is pending', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      await openTeacherCode([round('return total;')], [regradeBody('COMPLETED', { quality: 80 })]);

      expect(vi.getTimerCount()).toBe(0);
      vi.advanceTimersByTime(15000);
      await tick();
      http.expectNone(REGRADES);
    });

    it('offers no re-grade when the feature is off and the list answers 404', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(REVIEWS).flush({ published: [round('return total;')], draft: null });
      http.expectOne(REGRADES).flush(null, { status: 404, statusText: 'Not Found' });
      http.expectOne(GRADES).flush(gradesBody());
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      await tick();

      expect(fixture.componentInstance.regradeRound()).not.toBeNull();
      expect(fixture.componentInstance.regradeOffered()).toBe(false);
      expect(fixture.componentInstance.regradeHidden()).toBe(true);
    });

    it('also hides the re-grade when the 404 is a problem+json of the Gateway', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(REVIEWS).flush({ published: [round('return total;')], draft: null });
      http
        .expectOne(REGRADES)
        .flush(problemBody(404, 'route-not-found'), { status: 404, statusText: 'Not Found' });
      http.expectOne(GRADES).flush(gradesBody());
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      await tick();

      expect(fixture.componentInstance.regradeOffered()).toBe(false);
      expect(fixture.componentInstance.regradeHidden()).toBe(true);
    });

    it('does not offer the re-grade until a read has answered, and hides it on 404', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(REVIEWS).flush({ published: [round('return total;')], draft: null });
      await tick();

      expect(fixture.componentInstance.regradeRound()).not.toBeNull();
      expect(fixture.componentInstance.regradeOffered()).toBe(false);
      expect(fixture.componentInstance.regradeHidden()).toBe(false);

      http.expectOne(REGRADES).flush({ regrades: [] });
      http.expectOne(GRADES).flush(gradesBody());
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      await tick();
      expect(fixture.componentInstance.regradeOffered()).toBe(true);
    });

    it('keeps the answer of the request when the read after it fails', async () => {
      await openTeacherCode([round('return total;')]);

      fixture.componentInstance.requestRegrade();
      http
        .expectOne(REGRADES)
        .flush(regradeBody('COMPLETED', { quality: 80 }), { status: 202, statusText: 'Accepted' });
      await tick();
      http.expectOne(REGRADES).flush(null, { status: 502, statusText: 'Bad Gateway' });
      await tick();

      expect(fixture.componentInstance.latestRegrade()?.status).toBe('COMPLETED');
      expect(fixture.componentInstance.regradeOffered()).toBe(true);
    });

    it('keeps the refusal of a re-grade for the viewer', async () => {
      await openTeacherCode([round('return total;')]);

      fixture.componentInstance.requestRegrade();
      http.expectOne(REGRADES).flush(null, { status: 409, statusText: 'Conflict' });
      await tick();

      expect(fixture.componentInstance.reviewError()).toEqual({
        action: 'regrade',
        kind: 'conflict',
        fields: [],
      });
      expect(fixture.componentInstance.reviewBusy()).toBe(false);
    });

    it('publishes and then confirms the grade for the round that was just published', async () => {
      await openTeacherCode([]);

      fixture.componentInstance.publishReview({
        summary: 'Listo',
        adjustment: { quality: 80, reason: 'Compila con el punto y coma.' },
      });
      const publish = http.expectOne(PUBLISH);
      expect(publish.request.body).toEqual({ summary: 'Listo' });
      expect(http.match(GRADES)).toHaveLength(0);
      publish.flush({ ...round('return total;'), review_id: 'r2' });
      await tick();

      const adjust = http.expectOne(GRADES);
      expect(adjust.request.method).toBe('POST');
      expect(adjust.request.body).toEqual({
        quality: 80,
        reason: 'Compila con el punto y coma.',
        code_review_id: 'r2',
      });
      adjust.flush(
        { adjustment_id: 'j1', grade_revision: 2 },
        { status: 201, statusText: 'Created' },
      );
      await tick();

      http.expectOne(REVIEWS).flush({ published: [round('return total;')], draft: null });
      http.expectOne(GRADES).flush(gradesBody(2, 80));
      await tick();
      expect(fixture.componentInstance.gradeInfo()?.currentRevision).toBe(2);
      expect(fixture.componentInstance.reviewBusy()).toBe(false);
    });

    it('publishes without asking for a grade when the teacher left it empty', async () => {
      await openTeacherCode([]);

      fixture.componentInstance.publishReview({ summary: null, adjustment: null });
      http.expectOne(PUBLISH).flush(round('return total;'));
      await tick();

      http.expectOne(REVIEWS).flush({ published: [round('return total;')], draft: null });
      const reread = http.expectOne(GRADES);
      expect(reread.request.method).toBe('GET');
      reread.flush(gradesBody());
      await tick();
    });

    it('does not publish while the draft is still being read', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      const reviews = http.expectOne(REVIEWS);
      http.expectOne(REGRADES).flush({ regrades: [] });
      http.expectOne(GRADES).flush(gradesBody());
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      await tick();
      const bar = (): ReviewBarComponent =>
        fixture.debugElement.query(By.directive(ReviewBarComponent))
          .componentInstance as ReviewBarComponent;

      expect(
        (fixture.nativeElement as HTMLElement).querySelectorAll('app-review-bar'),
      ).toHaveLength(1);
      expect(fixture.componentInstance.reviewReady()).toBe(false);
      expect(bar().canPublish()).toBe(false);
      bar().openPublish();
      expect(bar().publishOpen()).toBe(false);
      fixture.componentInstance.publishReview({ summary: null, adjustment: null });
      http.expectNone(PUBLISH);

      reviews.flush({
        published: [],
        draft: { ...round(null), state: 'DRAFT', published_at: null },
      });
      await tick();
      expect(fixture.componentInstance.reviewReady()).toBe(true);
      expect(bar().draftCount()).toBe(1);
      expect(bar().canPublish()).toBe(true);
    });

    it('confirms a grade for the newest published round without publishing', async () => {
      await openTeacherCode([round('return total;')]);

      fixture.componentInstance.adjustGrade({ quality: 72.5, reason: 'Con las sugerencias.' });
      const adjust = http.expectOne(GRADES);
      expect(adjust.request.body).toEqual({
        quality: 72.5,
        reason: 'Con las sugerencias.',
        code_review_id: 'r1',
      });
      adjust.flush(
        { adjustment_id: 'j1', grade_revision: 2 },
        { status: 201, statusText: 'Created' },
      );
      await tick();

      http.expectOne(REVIEWS).flush({ published: [round('return total;')], draft: null });
      http.expectOne(GRADES).flush(gradesBody(2, 72.5));
      await tick();
      http.expectNone(PUBLISH);
    });

    it('reads the revisions again, and never retries the grade, when the request fails', async () => {
      await openTeacherCode([round('return total;')]);

      fixture.componentInstance.adjustGrade({ quality: 72.5, reason: 'Con las sugerencias.' });
      http.expectOne(GRADES).flush(null, { status: 503, statusText: 'Service Unavailable' });
      await tick();

      expect(fixture.componentInstance.reviewError()).toEqual({
        action: 'adjust',
        kind: 'serviceDown',
        fields: [],
      });
      http.expectOne(REVIEWS).flush({ published: [round('return total;')], draft: null });
      const reread = http.expectOne(GRADES);
      expect(reread.request.method).toBe('GET');
      reread.flush(gradesBody(2, 72.5));
      await tick();
      expect(fixture.componentInstance.gradeInfo()?.currentRevision).toBe(2);
    });

    it('keeps the review published and reports the grade when only the grade fails', async () => {
      await openTeacherCode([]);

      fixture.componentInstance.publishReview({
        summary: null,
        adjustment: { quality: 80, reason: 'Motivo.' },
      });
      http.expectOne(PUBLISH).flush({ ...round('return total;'), review_id: 'r2' });
      await tick();
      http.expectOne(GRADES).flush(null, { status: 409, statusText: 'Conflict' });
      await tick();

      expect(fixture.componentInstance.reviewError()?.action).toBe('adjust');
      http.expectOne(REVIEWS).flush({ published: [round('return total;')], draft: null });
      http.expectOne(GRADES).flush(gradesBody());
      await tick();
      expect(fixture.componentInstance.lastPublished()?.reviewId).toBe('r1');
    });

    it('does not read the grade revisions in student mode', async () => {
      await openReady();
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      http.expectOne(STUDENT_REVIEWS).flush({ published: [] });
      http.expectNone(GRADES);
    });

    it('does not read the re-corrections in student mode', async () => {
      await openReady();
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      http.expectOne(STUDENT_REVIEWS).flush({ published: [] });
      http.expectNone(REGRADES);
    });
  });

  describe('SQL submission review', () => {
    const sql = "  SELECT name, 'CamelCase' AS label\nFROM students;\n-- saved answer\n";
    const answer = (id = 'a1', script: string | null = sql): Record<string, unknown> => ({
      attempt_id: id,
      challenge_id: 'c1',
      challenge_type: 'SQL_QUERY',
      source: 'SELECT starter;',
      answer: { sql: script },
      revision: 4,
      status: 'SUBMITTED',
      submitted_at: '2026-10-09T10:00:00Z',
    });
    /** Diff of an SQL-Git delivery: the answer file is added by the student. */
    const sqlDiffBody = (): Record<string, unknown> => ({
      attempt_id: 'a1',
      base_sha: 'a'.repeat(40),
      submitted_sha: 'b'.repeat(40),
      truncated: false,
      files: [
        {
          path: 'solution.sql',
          previous_path: null,
          status: 'ADDED',
          additions: 1,
          deletions: 0,
          patch: '@@ -0,0 +1 @@\n+SELECT name FROM students;',
        },
      ],
    });
    const openSql = async (
      tab = 'technical',
      withoutCorrection = false,
      mode: 'INLINE' | 'WORKSPACE' = 'INLINE',
    ): Promise<void> => {
      challengeBody = { id: 'c1', language: 'SQL', type: 'SQL_QUERY' };
      await open({ tab, courseId: 'course' });
      http
        .expectOne(REVIEW('a1'))
        .flush(
          review(
            DELIVERED,
            withoutCorrection
              ? { feedback_state: 'NO_HISTORICAL_REFERENCE', correction: null }
              : {},
          ),
        );
      await answerList();
      await tick();
      // The attempt says where its SQL answer lives: the inline answer is read only for INLINE.
      http
        .match('/api/practical-challenge/attempts/a1')
        .forEach(request =>
          request.flush({ id: 'a1', practical_challenge_id: 'c1', resolution_mode: mode }),
        );
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline/result')).flush({
        attempt_id: 'a1',
        status: 'GRADED',
        quality: 100,
        items: [{ item_id: 'sql', correct: true }],
      });
      await tick();
    };
    const expectNoProjectReads = (): void => {
      http.expectNone(req => /\/submission(?:\/|$)|\/code-reviews|\/ai-evaluation/.test(req.url));
      http.expectNone(req => req.method !== 'GET');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-submission-code-viewer'),
      ).toBeNull();
    };

    it('shows the exact closed answer as read-only SQL without Git, diffs or execution', async () => {
      await openSql();
      expect(text()).toContain('practicalReview.sql.loading');
      http.expectOne(PRACTICAL('a1', 'inline')).flush(answer());
      await tick();
      const block = (fixture.nativeElement as HTMLElement).querySelector('generic-code-block');
      expect(block?.textContent).toContain(sql);
      expect(block?.textContent).not.toContain('SELECT starter;');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          'textarea, input, [contenteditable="true"]',
        ),
      ).toBeNull();
      expect(fixture.componentInstance.panels().map(panel => panel.id)).toEqual([
        'summary',
        'technical',
      ]);
      expectNoProjectReads();
    });

    it('waits for the attempt mode before choosing the SQL source', async () => {
      challengeBody = { id: 'c1', language: 'SQL', type: 'SQL_QUERY' };
      await open({ tab: 'technical', courseId: 'course' });
      http.expectOne(REVIEW('a1')).flush(review(DELIVERED));
      await answerList();
      await tick();

      // The answer mode is not known yet: no SQL block, no generic viewer and, above all, no error.
      expect(text()).toContain('practicalReview.sql.loading');
      http.expectNone(PRACTICAL('a1', 'inline'));
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-submission-code-viewer'),
      ).toBeNull();

      http
        .match('/api/practical-challenge/attempts/a1')
        .forEach(request =>
          request.flush({ id: 'a1', practical_challenge_id: 'c1', resolution_mode: 'INLINE' }),
        );
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline/result')).flush({
        attempt_id: 'a1',
        status: 'GRADED',
        quality: 100,
        items: [],
      });
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline')).flush(answer());
      await tick();

      expect(text()).not.toContain('practicalReview.sql.loading');
      expect(text()).toContain(sql);
    });

    it('reads the frozen Git delivery for an SQL attempt answered on the desktop', async () => {
      await openSql('technical', false, 'WORKSPACE');
      // The inline answer is never asked: an SQL-Git attempt has no answer in its row.
      http.expectNone(PRACTICAL('a1', 'inline'));

      http.expectOne(PRACTICAL('a1', 'submission')).flush({
        attempt_id: 'a1',
        submitted_sha: 'b'.repeat(40),
        submitted_at: '2026-10-09T10:00:00Z',
        files_available: true,
      });
      await tick();
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(sqlDiffBody());
      await tick();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-submission-code-viewer'),
      ).not.toBeNull();
      expect(text()).toContain('solution.sql');
      expect(text()).not.toContain('practicalReview.sql.failedBody');
      expect(text()).not.toContain('practicalReview.sql.absentBody');
    });

    it('shows the absent state for an SQL attempt frozen without a commit', async () => {
      await openSql('technical', false, 'WORKSPACE');
      http.expectOne(PRACTICAL('a1', 'submission')).flush({
        attempt_id: 'a1',
        submitted_sha: null,
        submitted_at: '2026-10-09T10:00:00Z',
        files_available: true,
      });
      await tick();
      // Nothing to compare: the frozen commit has no delivery to diff.
      http
        .match(PRACTICAL('a1', 'submission/diff'))
        .forEach(request => request.flush(sqlDiffBody()));
      await tick();

      expect(text()).toContain('practicalReview.sql.absentBody');
      expect(text()).not.toContain('practicalReview.sql.failedBody');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-submission-code-viewer'),
      ).toBeNull();
      http.expectNone(PRACTICAL('a1', 'inline'));
    });

    for (const status of [403, 404]) {
      it(`shows an access state without retry when the SQL answer answers ${status}`, async () => {
        await openSql();
        http
          .expectOne(PRACTICAL('a1', 'inline'))
          .flush({}, { status, statusText: status === 403 ? 'Forbidden' : 'Not Found' });
        await tick();

        expect(text()).toContain('practicalReview.sql.forbiddenBody');
        expect(text()).not.toContain('practicalReview.sql.failedBody');
        expect(
          Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll('generic-callout button'),
          ).some(button => button.textContent?.includes('practicalReview.retry')),
        ).toBe(false);
      });
    }

    it('shows an unexpected conflict as its own state without retry', async () => {
      await openSql();
      http.expectOne(PRACTICAL('a1', 'inline')).flush({}, { status: 409, statusText: 'Conflict' });
      await tick();

      expect(text()).toContain('practicalReview.sql.conflictBody');
      expect(text()).not.toContain('practicalReview.sql.failedBody');
      expect(
        Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll('generic-callout button'),
        ).some(button => button.textContent?.includes('practicalReview.retry')),
      ).toBe(false);
    });

    it('offers a retry when the attempt mode cannot be read', async () => {
      challengeBody = { id: 'c1', language: 'SQL', type: 'SQL_QUERY' };
      await open({ tab: 'technical', courseId: 'course' });
      http.expectOne(REVIEW('a1')).flush(review(DELIVERED));
      await answerList();
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline/result')).flush({
        attempt_id: 'a1',
        status: 'GRADED',
        quality: 100,
        items: [],
      });
      await tick();
      http
        .expectOne('/api/practical-challenge/attempts/a1')
        .flush({}, { status: 500, statusText: 'Failed' });
      await tick();

      expect(text()).toContain('practicalReview.sql.modeFailedBody');
      expect(text()).not.toContain('practicalReview.sql.failedBody');
      const retry = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('generic-callout button'),
      ).find(button => button.textContent?.includes('practicalReview.retry')) as HTMLButtonElement;
      expect(retry).toBeDefined();

      retry.click();
      await tick();
      http
        .expectOne('/api/practical-challenge/attempts/a1')
        .flush({ id: 'a1', practical_challenge_id: 'c1', resolution_mode: 'INLINE' });
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline')).flush(answer());
      await tick();

      expect(text()).not.toContain('practicalReview.sql.modeFailedBody');
      expect(text()).toContain(sql);
    });

    it('resolves a hidden-tab link to summary and keeps course context', async () => {
      await openSql('review');
      expect(fixture.componentInstance.activeTab()).toBe('summary');
      expect(fixture.componentInstance.backUrl()).toBe('/courses/course/progress/attempts');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '#student-review-panel-summary app-inline-result',
        ),
      ).toBeNull();
      http.expectNone(PRACTICAL('a1', 'inline'));
      expectNoProjectReads();
    });

    it('shows SQL feedback under the submission when there is no engine correction', async () => {
      await openSql('technical', true);
      http.expectOne(PRACTICAL('a1', 'inline')).flush(answer());
      await tick();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '#student-review-panel-technical app-inline-result',
        ),
      ).not.toBeNull();
      expectNoProjectReads();
    });

    it('does not read the SQL answer or grade while Motor withholds the result', async () => {
      challengeBody = { id: 'c1', language: 'SQL', type: 'SQL_QUERY' };
      await open({ tab: 'technical' });
      http.expectOne(REVIEW('a1')).flush(review({ ...DELIVERED, score: null, verdict: null }));
      await answerList();
      await tick();
      expect(fixture.componentInstance.view()).toBe('hidden');
      http.expectNone(PRACTICAL('a1', 'inline'));
      http.expectNone(PRACTICAL('a1', 'inline/result'));
      expectNoProjectReads();
    });

    it('distinguishes HTTP failure from an absent answer and retries the read', async () => {
      await openSql();
      http.expectOne(PRACTICAL('a1', 'inline')).flush({}, { status: 500, statusText: 'Failed' });
      await tick();
      expect(text()).toContain('practicalReview.sql.failedBody');
      expect(text()).not.toContain('practicalReview.sql.absentBody');
      const retry = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('generic-callout button'),
      ).find(button => button.textContent?.includes('practicalReview.retry')) as HTMLButtonElement;
      retry.click();
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline')).flush(answer('a1', null));
      await tick();
      expect(text()).toContain('practicalReview.sql.absentBody');
      expect(text()).not.toContain('practicalReview.sql.failedBody');
      expectNoProjectReads();
    });

    it('does not substitute the starter or an answer that is still open', async () => {
      await openSql();
      http.expectOne(PRACTICAL('a1', 'inline')).flush({ ...answer(), status: 'IN_PROGRESS' });
      await tick();
      expect(fixture.componentInstance.submittedSql()).toBeNull();
      expect(text()).not.toContain('SELECT starter;');
      expect(text()).toContain('practicalReview.sql.absentBody');
    });

    it('reads the closed last autosave after deadline without submitting or running it', async () => {
      await openSql();
      http.expectOne(PRACTICAL('a1', 'inline')).flush({
        ...answer(),
        deadline: '2026-10-09T10:00:00Z',
        saved_at: '2026-10-09T09:59:58Z',
      });
      await tick();
      expect(fixture.componentInstance.submittedSql()).toBe(sql);
      expectNoProjectReads();
    });

    it('cancels the answer read when the screen is destroyed', async () => {
      await openSql();
      const pending = http.expectOne(PRACTICAL('a1', 'inline'));
      fixture.destroy();
      expect(pending.cancelled).toBe(true);
    });

    it('cancels the prior read on navigation and rejects a mismatched attempt response', async () => {
      await openSql();
      const pending = http.expectOne(PRACTICAL('a1', 'inline'));
      attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
      await tick();
      expect(pending.cancelled).toBe(true);
      expect(fixture.componentInstance.submittedSql()).toBeNull();
      http.expectOne(REVIEW('a2')).flush(review({ ...DELIVERED, attempt_id: 'a2' }));
      await tick();
      await tick();
      http
        .expectOne('/api/practical-challenge/attempts/a2')
        .flush({ id: 'a2', practical_challenge_id: 'c1', resolution_mode: 'INLINE' });
      await tick();
      http
        .expectOne(PRACTICAL('a2', 'inline/result'))
        .flush({ attempt_id: 'a2', status: 'GRADED', items: [] });
      http.expectOne(PRACTICAL('a2', 'inline')).flush(answer('a1'));
      http
        .match(req => req.url.includes('/review-mark'))
        .forEach(req => req.flush(null, { status: 204, statusText: 'No Content' }));
      await tick();
      expect(fixture.componentInstance.submittedSql()).toBeNull();
      expect(text()).not.toContain(sql);
      expectNoProjectReads();
    });

    it('drops the previous query while loading another attempt', async () => {
      await openSql();
      http.expectOne(PRACTICAL('a1', 'inline')).flush(answer());
      await tick();
      expect(fixture.componentInstance.submittedSql()).toBe(sql);
      attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
      await tick();
      expect(fixture.componentInstance.submittedSql()).toBeNull();
      expect(text()).not.toContain(sql);
      http.expectOne(REVIEW('a2')).flush(review({ ...DELIVERED, attempt_id: 'a2' }));
      await tick();
      await tick();
      http
        .expectOne('/api/practical-challenge/attempts/a2')
        .flush({ id: 'a2', practical_challenge_id: 'c1', resolution_mode: 'INLINE' });
      await tick();
      http
        .expectOne(PRACTICAL('a2', 'inline/result'))
        .flush({ attempt_id: 'a2', status: 'GRADED', items: [] });
      http.expectOne(PRACTICAL('a2', 'inline')).flush(answer('a2', 'SELECT 2;'));
      http
        .match(req => req.url.includes('/review-mark'))
        .forEach(req => req.flush(null, { status: 204, statusText: 'No Content' }));
      await tick();
      expect(fixture.componentInstance.submittedSql()).toBe('SELECT 2;');
    });
  });

  describe('inline attempts', () => {
    const missing = { status: 404, statusText: 'Not Found' };

    const openWithoutCorrection = async (): Promise<void> => {
      await openReady(
        [],
        review({}, { feedback_state: 'NO_HISTORICAL_REFERENCE', correction: null }),
      );
      http.match(PRACTICAL('a1', 'submission')).forEach(request => request.flush({}, missing));
      await tick();
    };

    it('shows the result of the attempt when it was solved in the browser', async () => {
      await openWithoutCorrection();
      http.expectOne('/api/practical-challenge/attempts/a1').flush({
        id: 'a1',
        practical_challenge_id: 'c1',
        resolution_mode: 'INLINE',
      });
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline/result')).flush({
        attempt_id: 'a1',
        status: 'GRADED',
        quality: 50,
        items: [{ item_id: 'bugs', correct: true }],
      });
      await tick();

      expect(text()).toContain('inlineAttempt.result.bugsFound');
      expect(text()).not.toContain('practicalReview.technical.unavailable');
      expect(
        (fixture.nativeElement as HTMLElement).querySelectorAll('app-review-bar'),
      ).toHaveLength(0);
    });

    it('does not show the student a technical notice for an attempt solved on the desktop', async () => {
      await openWithoutCorrection();
      http.expectOne('/api/practical-challenge/attempts/a1').flush({
        id: 'a1',
        practical_challenge_id: 'c1',
        resolution_mode: 'WORKSPACE',
      });
      await tick();

      expect(text()).not.toContain('practicalReview.technical.unavailable');
      http.expectNone(PRACTICAL('a1', 'inline/result'));
    });

    it('does not ask how the attempt was solved when it has a correction', async () => {
      await openReady();
      http.match(PRACTICAL('a1', 'submission')).forEach(request => request.flush({}, missing));
      await tick();

      http.expectNone('/api/practical-challenge/attempts/a1');
    });
  });

  describe('inline attempts reviewed by the teacher', () => {
    const bugReview = {
      attempt_id: 'a1',
      challenge_type: 'BUG_HUNTING',
      status: 'SUBMITTED',
      source: 'int a = 1;\nint b = a / 0;\n',
      line_count: 2,
      marked_ranges: [{ from: 1, to: 1, correct: false }],
      bugs: [{ id: 'b1', lines: { from: 2, to: 2 }, description: 'Divide por cero' }],
      blanks: [],
    };
    const completionReview = {
      attempt_id: 'a1',
      challenge_type: 'CODE_COMPLETION',
      status: 'SUBMITTED',
      source: 'if ([[1]]) {}',
      line_count: 1,
      marked_ranges: [],
      bugs: [],
      blanks: [
        {
          blank_id: 'cond',
          number: 1,
          kind: 'OPTIONS',
          answer: 'i <= n',
          correct: false,
          expected: 'i < n',
          accepted: [],
        },
      ],
    };

    /** Opens the delivery of an inline attempt, which Motor reports without an engine correction. */
    const openInlineDelivery = async (type: string): Promise<void> => {
      challengeBody = { id: 'c1', language: 'JAVA', type };
      await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
      http
        .expectOne(REVIEW('a1'))
        .flush(review(DELIVERED, { feedback_state: 'NO_HISTORICAL_REFERENCE', correction: null }));
      await answerTeacherReads();
      await tick();
      await answerDelivery();
      await answerSummary();
      await answerName();
      fixture.componentInstance.selectTab('technical');
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline/result')).flush({
        attempt_id: 'a1',
        status: 'GRADED',
        quality: 0,
        items: [{ item_id: 'bugs', correct: false }],
      });
      http
        .match(req => req.url === TEACHER_REVIEWS || req.url.endsWith('/grade-adjustments'))
        .forEach(req => req.flush({ published: [], draft: null, adjustments: [] }));
      await tick();
    };
    const panel = (): HTMLElement =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        '#student-review-panel-technical',
      )!;
    const expectNoGitReads = (): void => {
      http.expectNone(req => /\/submission\/(diff|files)|\/regrades|\/ai-evaluation/.test(req.url));
    };

    it('shows the marked lines of a bug hunting answer instead of a repository', async () => {
      await openInlineDelivery('BUG_HUNTING');
      http.expectOne(PRACTICAL('a1', 'inline/review')).flush(bugReview);
      await tick();

      expect(panel().querySelector('app-inline-bug-review')).not.toBeNull();
      expect(panel().querySelector('app-submission-code-viewer')).toBeNull();
      expect(panel().querySelector('.code-line-wrong')?.textContent).toContain('int a = 1;');
      expectNoGitReads();
    });

    it('lets the teacher adjust the grade of an inline answer, with no code review round', async () => {
      const grades = '/api/practical-challenge/assessment/attempts/a1/grade-adjustments';
      await openInlineDelivery('BUG_HUNTING');
      http.expectOne(PRACTICAL('a1', 'inline/review')).flush(bugReview);
      await tick();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-submission-code-viewer'),
      ).toBeNull();
      expect(
        (fixture.nativeElement as HTMLElement).querySelectorAll('app-review-bar'),
      ).toHaveLength(1);
      const bar = fixture.debugElement.query(By.directive(ReviewBarComponent));
      expect(bar).not.toBeNull();
      const barInstance = bar.componentInstance as ReviewBarComponent;
      expect(barInstance.adjustAvailable()).toBe(true);
      barInstance.gradeAdjust.emit({
        quality: 80,
        reason: 'Marcó bien el bug principal.',
      });
      await tick();

      const adjust = http.expectOne(grades);
      expect(adjust.request.method).toBe('POST');
      expect(adjust.request.body).toEqual({
        quality: 80,
        reason: 'Marcó bien el bug principal.',
        code_review_id: null,
      });
      adjust.flush(
        { adjustment_id: 'j1', grade_revision: 2 },
        { status: 201, statusText: 'Created' },
      );
      await tick();
      http.expectOne(TEACHER_REVIEWS).flush({ published: [], draft: null });
      http.expectOne(grades).flush({
        attempt_id: 'a1',
        current_revision: 2,
        current_quality: 80,
        required_minimums_met: null,
        adjustments: [],
      });
      await tick();

      expect(fixture.componentInstance.gradeInfo()?.currentRevision).toBe(2);
    });

    it('shows the answer of each blank of a code completion answer', async () => {
      await openInlineDelivery('CODE_COMPLETION');
      http.expectOne(PRACTICAL('a1', 'inline/review')).flush(completionReview);
      await tick();

      expect(panel().querySelector('app-inline-completion-review')).not.toBeNull();
      expect(
        panel().querySelector('app-inline-completion-review .tpi-badge')?.textContent,
      ).toContain('i <= n');
      expectNoGitReads();
    });

    it('does not report run data, since an inline answer is never run', async () => {
      await openInlineDelivery('BUG_HUNTING');
      http.expectOne(PRACTICAL('a1', 'inline/review')).flush(bugReview);
      await tick();

      expect(panel().querySelector('app-run-telemetry')).toBeNull();
      expect(panel().textContent).not.toContain('practicalReview.tabs.noRun');
    });

    it('shows only how many answers were right and wrong in the review tab', async () => {
      await openInlineDelivery('BUG_HUNTING');
      http.expectOne(PRACTICAL('a1', 'inline/review')).flush(bugReview);
      await tick();
      fixture.componentInstance.selectTab('review');
      await tick();
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      await tick();

      const result = (fixture.nativeElement as HTMLElement).querySelector(
        '#student-review-panel-review app-inline-result',
      )!;
      expect(result.querySelector('ul')).toBeNull();
      expect(result.querySelectorAll('.counts generic-badge').length).toBe(2);
      expect(result.textContent).toContain('inlineAttempt.result.rightCount');
      expect(result.textContent).toContain('inlineAttempt.result.wrongCount');
      // Bug hunting is graded all or nothing, which the counts alone would not tell.
      expect(result.textContent).toContain('inlineAttempt.result.ruleAllOrNothingBugs');
      expect(fixture.componentInstance.inlineCounts()).toEqual({
        right: 0,
        wrong: 1,
        scoringMode: 'ALL_OR_NOTHING',
        bugHunting: true,
        answerKind: null,
      });
      expect(result.textContent).not.toContain('inlineAttempt.result.answer');
    });

    it('tells a proportional code completion apart in the review tab', async () => {
      await openInlineDelivery('CODE_COMPLETION');
      http
        .expectOne(PRACTICAL('a1', 'inline/review'))
        .flush({ ...completionReview, scoring_mode: 'PROPORTIONAL' });
      await tick();
      fixture.componentInstance.selectTab('review');
      await tick();
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      await tick();

      const result = (fixture.nativeElement as HTMLElement).querySelector(
        '#student-review-panel-review app-inline-result',
      )!;
      expect(result.textContent).toContain('inlineAttempt.result.ruleProportional');
      // The blanks were picked from the teacher's blocks, which the line under the rule says.
      expect(result.textContent).toContain('inlineAttempt.result.answerOptions');
      expect(fixture.componentInstance.inlineCounts()).toEqual({
        right: 0,
        wrong: 1,
        scoringMode: 'PROPORTIONAL',
        bugHunting: false,
        answerKind: 'OPTIONS',
      });
    });

    it.each([
      [['FREE_TEXT', 'FREE_TEXT'], 'FREE_TEXT', 'inlineAttempt.result.answerWritten'],
      [['OPTIONS', 'FREE_TEXT'], 'MIXED', 'inlineAttempt.result.answerMixed'],
    ])('says the blanks were %j as %s in the review tab', async (kinds, answerKind, key) => {
      await openInlineDelivery('CODE_COMPLETION');
      const blank = completionReview.blanks[0];
      http.expectOne(PRACTICAL('a1', 'inline/review')).flush({
        ...completionReview,
        blanks: kinds.map((kind, index) => ({
          ...blank,
          blank_id: `b${index}`,
          number: index + 1,
          kind,
        })),
      });
      await tick();
      fixture.componentInstance.selectTab('review');
      await tick();
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      await tick();

      expect(fixture.componentInstance.inlineCounts()?.answerKind).toBe(answerKind);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '#student-review-panel-review app-inline-result',
        )?.textContent,
      ).toContain(key);
    });

    it('shows the grade of the items instead of a missing correction', async () => {
      await openInlineDelivery('BUG_HUNTING');
      http.expectOne(PRACTICAL('a1', 'inline/review')).flush(bugReview);
      await tick();

      expect(fixture.componentInstance.inlineResult()?.items).toEqual([
        { itemId: 'bugs', correct: false },
      ]);
    });

    it('explains a failed read and asks again on retry', async () => {
      await openInlineDelivery('BUG_HUNTING');
      http
        .expectOne(PRACTICAL('a1', 'inline/review'))
        .flush({}, { status: 500, statusText: 'Failed' });
      await tick();

      expect(panel().textContent).toContain('practicalReview.inline.failedBody');
      const retry = Array.from(panel().querySelectorAll('generic-callout button')).find(button =>
        button.textContent?.includes('practicalReview.retry'),
      ) as HTMLButtonElement;
      retry.click();
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline/review')).flush(bugReview);
      await tick();

      expect(panel().querySelector('app-inline-bug-review')).not.toBeNull();
    });

    it('falls back to the repository when the attempt still answered in Git', async () => {
      await openInlineDelivery('BUG_HUNTING');
      http
        .expectOne(PRACTICAL('a1', 'inline/review'))
        .flush({}, { status: 409, statusText: 'Conflict' });
      await tick();
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      http.match(req => req.url.endsWith('/regrades')).forEach(req => req.flush({ regrades: [] }));
      await tick();

      expect(panel().querySelector('app-inline-bug-review')).toBeNull();
      expect(panel().querySelector('app-submission-code-viewer')).not.toBeNull();
    });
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
      http.expectOne(STUDENT_REVIEWS).flush({ published: [] });
      await tick();
    };

    it.each(['JAVA', 'JAVASCRIPT'])(
      'preserves project tabs and code reads for %s',
      async language => {
        challengeBody = { id: 'c1', language, type: 'ALGORITHMS' };
        await openCode();
        http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
        await tick();
        expect(fixture.componentInstance.panels().map(panel => panel.id)).toEqual([
          'summary',
          'review',
          'technical',
        ]);
        expect(
          (fixture.nativeElement as HTMLElement).querySelector('app-submission-code-viewer'),
        ).not.toBeNull();
        http.expectNone(PRACTICAL('a1', 'inline'));
        http.expectNone(PRACTICAL('a1', 'inline/result'));
      },
    );

    it.each([404, 503])(
      'keeps project reads usable when challenge metadata fails with %s',
      async status => {
        challengeFailure = { status, statusText: 'Unavailable' };
        await openCode();
        http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
        await tick();

        expect(text()).toContain('practicalReview.delivery.metadataFailedBody');
        expect(text()).not.toContain('practicalReview.sql.failed');
        expect(text()).toContain('practicalReview.outcome.verdict.passed');
        expect(
          (fixture.nativeElement as HTMLElement).querySelector('app-submission-code-viewer'),
        ).not.toBeNull();

        fixture.componentInstance.codeView.set('files');
        await tick();
        http.expectOne(PRACTICAL('a1', 'submission/files')).flush({
          attempt_id: 'a1',
          files: [{ path: 'Main.java', content: 'class A {}' }],
        });
        await tick();
        expect(text()).toContain('class A {}');
      },
    );

    it('waits for delayed SQL metadata before starting project reads', async () => {
      deferChallenge = true;
      await open({ tab: 'technical' });
      http.expectOne(REVIEW('a1')).flush(review(DELIVERED));
      await answerList();
      await tick();
      http.expectNone(req => /\/submission(?:\/|$)|\/code-reviews|\/ai-evaluation/.test(req.url));

      http.expectOne('/api/practical-challenge/challenges/c1').flush({
        id: 'c1',
        language: 'SQL',
        type: 'SQL_QUERY',
      });
      await tick();
      http
        .expectOne('/api/practical-challenge/attempts/a1')
        .flush({ id: 'a1', practical_challenge_id: 'c1', resolution_mode: 'INLINE' });
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline/result')).flush({
        attempt_id: 'a1',
        status: 'GRADED',
        items: [],
      });
      http.expectOne(PRACTICAL('a1', 'inline')).flush({
        attempt_id: 'a1',
        challenge_id: 'c1',
        challenge_type: 'SQL_QUERY',
        status: 'SUBMITTED',
        answer: { sql: 'SELECT 1;' },
      });
      await tick();
      expect(fixture.componentInstance.submittedSql()).toBe('SELECT 1;');
      http.expectNone(req => /\/submission(?:\/|$)|\/code-reviews|\/ai-evaluation/.test(req.url));
    });

    it('recovers the SQL viewer when retrying failed challenge metadata', async () => {
      challengeFailure = { status: 503, statusText: 'Unavailable' };
      await openCode();
      http
        .expectOne(PRACTICAL('a1', 'submission/diff'))
        .flush({}, { status: 409, statusText: 'No repository' });
      await tick();
      const retry = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('generic-callout button'),
      ).find(button => button.textContent?.includes('practicalReview.retry')) as HTMLButtonElement;
      challengeFailure = undefined;
      challengeBody = { id: 'c1', language: 'SQL', type: 'SQL_QUERY' };
      retry.click();
      await tick();
      await tick();
      http
        .expectOne('/api/practical-challenge/attempts/a1')
        .flush({ id: 'a1', practical_challenge_id: 'c1', resolution_mode: 'INLINE' });
      await tick();
      http.expectOne(PRACTICAL('a1', 'inline/result')).flush({
        attempt_id: 'a1',
        status: 'GRADED',
        items: [],
      });
      http.expectOne(PRACTICAL('a1', 'inline')).flush({
        attempt_id: 'a1',
        challenge_id: 'c1',
        challenge_type: 'SQL_QUERY',
        status: 'SUBMITTED',
        answer: { sql: 'SELECT 2;' },
      });
      await tick();
      expect(fixture.componentInstance.submittedSql()).toBe('SELECT 2;');
      expect(text()).not.toContain('practicalReview.delivery.metadataFailedBody');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-submission-code-viewer'),
      ).toBeNull();
      http.expectNone(req => /\/submission(?:\/|$)|\/code-reviews|\/ai-evaluation/.test(req.url));
    });

    it('loads the changes only when the section is opened, and the files only on request', async () => {
      await openReady();

      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
      http.expectNone(PRACTICAL('a1', 'submission/diff'));
      http.expectNone(PRACTICAL('a1', 'submission/files'));
      fixture.componentInstance.codeOpen.set(true);
      await tick();
      http.expectOne(PRACTICAL('a1', 'submission/diff')).flush(diffBody());
      http.expectOne(STUDENT_REVIEWS).flush({ published: [] });
      await tick();
      expect(text()).toContain('practicalReview.code.readOnly');
      http.expectNone(PRACTICAL('a1', 'submission/files'));

      fixture.componentInstance.codeView.set('files');
      await tick();
      http
        .expectOne(PRACTICAL('a1', 'submission/files'))
        .flush({ attempt_id: 'a1', files: [{ path: 'Main.java', content: 'class A {}' }] });
      await tick();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-view="files"]'),
      ).not.toBeNull();
    });

    for (const [status, key] of [
      [409, 'practicalReview.code.noSubmission'],
      [413, 'practicalReview.code.tooLarge'],
      [503, 'practicalReview.code.serviceDown'],
    ] as const) {
      it(`shows its own message on ${status} and keeps the grade and the feedback`, async () => {
        await openCode();
        http.expectOne(PRACTICAL('a1', 'submission/diff')).flush({}, { status, statusText: 'Err' });
        await tick();
        expect(text()).toContain(key);
        expect(text()).toContain('practicalReview.outcome.verdict.passed');
        expect(text()).toContain('practicalReview.resultBreakdown.found');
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
    expect(text()).toContain('practicalReview.resultBreakdown.found');

    attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
    await tick();
    expect(text()).not.toContain('practicalReview.resultBreakdown.found');
    http.expectOne(REVIEW('a2')).flush(review({ attempt_id: 'a2', attempt_number: 2, score: 9 }));
    await tick();
    // A new result brings its own history and progress reads.
    await answerList([listRow('a1', 1, 4), listRow('a2', 2, 9)]);
    const secondAttemptRow = fixture.componentInstance.breakdown()?.rows[0];
    if (secondAttemptRow) fixture.componentInstance.syncSelectedCriterion(secondAttemptRow.id);
    await tick();

    http
      .expectOne(PRACTICAL('a2', 'submission'))
      .flush({ attempt_id: 'a2', files_available: true });
    await tick();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('app-result-outcome .row-toggle')
      ?.click();
    await tick();
    expect(text()).toContain('practicalReview.resultBreakdown.found');
    http.expectNone(PRACTICAL('a1', 'correction'));

    attemptParam.next(convertToParamMap({ attemptId: 'a1' }));
    await tick();
    expect(fixture.componentInstance.current()?.attemptId).toBe('a1');
    const firstAttemptRow = fixture.componentInstance.breakdown()?.rows[0];
    if (firstAttemptRow) fixture.componentInstance.syncSelectedCriterion(firstAttemptRow.id);
    await tick();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('app-result-outcome .row-toggle')
      ?.click();
    await tick();
    expect(text()).toContain('practicalReview.resultBreakdown.found');
    http
      .expectOne(PRACTICAL('a1', 'review-mark'))
      .flush(null, { status: 204, statusText: 'No Content' });
    http
      .match(req => /\/accounting\/courses\/[^/]+\/accounts\/me$/.test(req.url))
      .forEach(req => req.flush({ currentLives: 3 }));
    // The life outcome may still be in flight after navigation.
    http.expectNone(req => !req.url.endsWith(LIFE_OUTCOME_SUFFIX));
  });

  it('shows selected grade and verdict without duplicate counted grades or review metrics', async () => {
    await openReady([listRow('a1', 1, 75), listRow('a2', 2, 60)]);

    http
      .expectOne(PRACTICAL('a1', 'submission'))
      .flush({ attempt_id: 'a1', files_available: true });
    await tick();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-review-metrics')).toBeNull();
    expect(host.querySelector('app-result-outcome')).not.toBeNull();
    expect(host.textContent).toContain('75');
    expect(host.textContent).toContain('practicalReview.outcome.verdict.passed');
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
    expect(text()).not.toContain('practicalReview.resultBreakdown.found');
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
      http
        .match(() => true)
        .filter(req => !req.cancelled)
        .forEach(req => req.flush({}));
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
      expect(text()).toContain('practicalReview.breakdown.failed');
      expect(text()).not.toContain('practicalReview.technical.failed');
      fixture.componentInstance.reloadCorrection();
      await tick();
      http.expectOne(REVIEW('a1')).flush(review());
      await tick();
      const correctedRow = fixture.componentInstance.breakdown()?.rows[0];
      if (correctedRow) fixture.componentInstance.syncSelectedCriterion(correctedRow.id);
      await tick();
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('app-result-outcome .row-toggle')
        ?.click();
      await tick();
      expect(text()).not.toContain('practicalReview.breakdown.failed');
      expect(text()).toContain('practicalReview.resultBreakdown.found');
      await drain();
    });

    it('shows no technical block to the student without a correction reference', async () => {
      await openReady(
        [],
        review({}, { feedback_state: 'NO_HISTORICAL_REFERENCE', correction: null }),
      );
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: false });
      await tick();
      // Without a correction the page first asks how the attempt was solved (G05 inline attempts).
      http.expectOne('/api/practical-challenge/attempts/a1').flush({
        id: 'a1',
        practical_challenge_id: 'c1',
        resolution_mode: 'WORKSPACE',
      });
      await tick();
      expect(text()).not.toContain('practicalReview.technical.unavailable');
      expect(text()).not.toContain('practicalReview.technical.failed');
      expect(text()).toContain('practicalReview.outcome.verdict.passed');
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
      expect(text()).toContain('practicalReview.outcome.eyebrow');
      await drain();
    });
  });

  describe('a result that is still pending', () => {
    it('reads it again while it waits, and shows the grade once the correction lands', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      await open();
      http
        .expectOne(REVIEW('a1'))
        .flush(review({ status: 'EVALUATING', score: null, verdict: null }));
      await answerList();
      await tick();
      expect(fixture.componentInstance.view()).toBe('notCorrected');

      vi.advanceTimersByTime(5000);
      await tick();
      http.expectOne(REVIEW('a1')).flush(review({ score: null, verdict: null }));
      await tick();
      expect(fixture.componentInstance.view()).toBe('hidden');

      // A result hidden by the teacher can stay so for good, so the timer stops asking.
      vi.advanceTimersByTime(15000);
      await tick();
      expect(http.match(req => req.url === REVIEW('a1')).length).toBe(0);
      await drain();
    });

    it('does not run a timer when the result is already available', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      await openReady();
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: false });
      await tick();
      expect(fixture.componentInstance.view()).toBe('ready');

      vi.advanceTimersByTime(15000);
      await tick();
      expect(http.match(req => req.url === REVIEW('a1')).length).toBe(0);
    });
  });

  describe('attempt that counts for the node', () => {
    it('does not ask for the counted attempt of an attempt opened without a node', async () => {
      await openReady();
      http.expectNone(req => req.url.includes('/counted-attempt'));
      await drain();
    });

    it("reads the counted attempt of the reviewed student in teacher mode, never the teacher's own", async () => {
      await openTeacher({ ...DELIVERED, node_id: 'n1' });
      http.expectNone(COUNTED('n1'));
      http
        .expectOne(
          '/api/engine-challenge/courses/course/students/student-1/nodes/n1/challenges/c1/counted-attempt',
        )
        .flush({ state: 'COUNTED', counted_attempt_id: 'a1' });
      await drain();
    });

    it("reads the reviewed student's counted attempt when a non-owner opens the student route", async () => {
      await open();
      TestBed.inject(TokenStoreService).setFromMe({ id: 'professor-1' } as MeResponse);
      http.expectOne(REVIEW('a1')).flush(review({ node_id: 'n1' }));
      await tick();
      http
        .expectOne(
          '/api/engine-challenge/courses/course/students/student-1/nodes/n1/challenges/c1/counted-attempt',
        )
        .flush({ state: 'COUNTED', counted_attempt_id: 'a1' });
      http.expectNone(COUNTED('n1'));
      await answerList();
      await tick();
      await drain();
    });

    it('leaves the card empty when the counted attempt answers 403 and asks only once', async () => {
      await openTeacher({ ...DELIVERED, node_id: 'n1' });
      http
        .expectOne(
          '/api/engine-challenge/courses/course/students/student-1/nodes/n1/challenges/c1/counted-attempt',
        )
        .flush({}, { status: 403, statusText: 'Forbidden' });
      await tick();
      expect(fixture.componentInstance.counted()).toBeNull();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-testid="counted-attempt"]'),
      ).toBeNull();
      http.expectNone(req => req.url.includes('/counted-attempt'));
      await drain();
    });

    it('asks Practical for the AI evaluation in teacher mode too, once the details are open', async () => {
      await openTeacher();
      http.expectNone(PRACTICAL('a1', 'ai-evaluation'));
      fixture.componentInstance.detailsOpen.set(true);
      await tick();
      http
        .expectOne(PRACTICAL('a1', 'ai-evaluation'))
        .flush(null, { status: 404, statusText: 'Not Found' });
      await tick();
      expect(text()).toContain('practicalReview.aiEvaluation.title');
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
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-counted-attempt-card'),
      ).toBeNull();
      await drain();
    });

    it('does not show the counted attempt notice when another attempt counts', async () => {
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
      expect(host.querySelector('app-counted-attempt-card')).toBeNull();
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

  describe('automatic grading feedback', () => {
    const CRITERIA = '/api/practical-challenge/attempts/a1/llm-grading-rubric/criteria';
    const WIRE_FEEDBACK = {
      feedback_id: 'f1',
      grade: 85.5,
      origin: 'AUTOMATIC',
      teacher_modified: false,
      revision: 1,
      published_at: '2026-10-20T12:00:00Z',
      content: {
        summary: 'Buen trabajo en general.',
        criteria: [{ criterion_id: 'code_quality', feedback: 'Mejorar los nombres.' }],
        comments: [
          {
            comment_id: 'g1',
            criterion_id: 'code_quality',
            path: 'src/Calculator.java',
            start_line: 10,
            end_line: 12,
            body: 'Extraé la constante repetida.',
          },
        ],
      },
    };
    const WIRE_CRITERIA = {
      rubric_version_id: 'version-1',
      challenge_id: 'c1',
      rubric_version: 1,
      criteria: [
        {
          criterion_id: 'code_quality',
          label: 'Calidad de código',
          description: 'Nombres y estructura.',
          weight: 100,
        },
      ],
    };
    const WIRE_DRAFT = {
      feedback_id: 'f1',
      base_revision: 1,
      content: {
        ...WIRE_FEEDBACK.content,
        summary: 'Borrador: buen trabajo.',
      },
    };

    /** Opens the review tab and answers the reads it triggers. */
    const openReviewTab = async (body: Record<string, unknown>): Promise<void> => {
      fixture.componentInstance.selectTab('review');
      await tick();
      http
        .expectOne(fixture.componentInstance.isTeacher ? TEACHER_REVIEWS : STUDENT_REVIEWS)
        .flush(body);
      await tick();
      http
        .match(PRACTICAL('a1', 'ai-evaluation'))
        .forEach(request => request.flush({}, { status: 404, statusText: 'Not found' }));
      http.match(CRITERIA).forEach(request => request.flush(WIRE_CRITERIA));
      await tick();
    };

    /** Answers the Practical reads of the student route before the review tab opens. */
    const answerStudentDelivery = async (): Promise<void> => {
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();
    };

    /** Answers the code-review re-read that every successful feedback write triggers. */
    const answerReload = async (): Promise<void> => {
      await tick();
      http
        .match(TEACHER_REVIEWS)
        .forEach(request => request.flush({ published: [], draft: null, grading_feedback: null }));
      await tick();
    };

    it('shows the published summary and observations to the student, read only', async () => {
      await openReady();
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: null },
      });

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-grading-feedback'),
      ).not.toBeNull();
      expect(text()).toContain('Buen trabajo en general.');
      expect(text()).toContain('Extraé la constante repetida.');
      expect(fixture.componentInstance.gradingFeedback().published?.content.summary).toBe(
        'Buen trabajo en general.',
      );
      expect(fixture.componentInstance.gradingFeedback().draft).toBeNull();
      // The rows are engine dimensions, which do not carry the explanation of each criterion.
      expect(
        fixture.componentInstance.gradingFeedback().published?.content.criteria[0].feedback,
      ).toBe('Mejorar los nombres.');
      expect(text()).not.toContain('Abrir borrador');
      expect(text()).not.toContain('Editar la devolución');
    });

    it('does not repeat in the technical block the legacy line the publication already shows as its summary', async () => {
      await openReady(
        [],
        review(
          {},
          { correction: { ...correction(), feedback: ['Resumen publicado.'], feedback_items: [] } },
        ),
      );
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: {
          published: {
            ...WIRE_FEEDBACK,
            content: { summary: 'Resumen publicado.', criteria: [], comments: [] },
          },
          draft: null,
        },
      });

      expect(fixture.componentInstance.showTechnical()).toBe(false);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-grading-feedback'),
      ).not.toBeNull();
    });

    it('does not show the fixed summary of a plan publication, nor its copy in the technical block', async () => {
      const fixed =
        'Automatic evaluation completed. Consult the original criterion breakdown and required minima.';
      await openReady(
        [],
        review({}, { correction: { ...correction(), feedback: [fixed], feedback_items: [] } }),
      );
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: {
          published: {
            ...WIRE_FEEDBACK,
            content: { summary: fixed, criteria: [], comments: [] },
          },
          draft: null,
        },
      });

      expect(fixture.componentInstance.showGradingFeedback()).toBe(false);
      expect(fixture.componentInstance.showTechnical()).toBe(false);
      expect(text()).not.toContain('Automatic evaluation completed');
    });

    it('shows the published summary to the student in the automatic feedback block', async () => {
      await openReady();
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: {
          published: {
            ...WIRE_FEEDBACK,
            content: { summary: 'Resumen del evaluador.', criteria: [], comments: [] },
          },
          draft: null,
        },
      });

      expect(fixture.componentInstance.showGradingFeedback()).toBe(true);
      expect(fixture.componentInstance.gradingFeedback().published?.content.summary).toBe(
        'Resumen del evaluador.',
      );
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-grading-feedback'),
      ).not.toBeNull();
      expect(text()).toContain('Resumen del evaluador.');
    });

    it('hides the automatic feedback block from the student when the publication has nothing else to say', async () => {
      await openReady();
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: {
          published: {
            ...WIRE_FEEDBACK,
            content: { summary: '  ', criteria: [], comments: [] },
          },
          draft: null,
        },
      });

      expect(fixture.componentInstance.showGradingFeedback()).toBe(false);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-grading-feedback'),
      ).toBeNull();
    });

    it('shows AI criteria before the publication without technical metrics or private drafts', async () => {
      await openReady(
        [],
        review({}, { correction_id: null, correction: null, feedback_state: 'NOT_CORRECTED' }),
      );
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: WIRE_DRAFT },
      });
      const host = fixture.nativeElement as HTMLElement;
      const table = host.querySelector('app-result-breakdown');
      expect(table).not.toBeNull();
      expect(host.querySelector('app-grading-feedback')).not.toBeNull();
      expect(fixture.componentInstance.breakdown()?.rows[0]).toMatchObject({
        label: WIRE_CRITERIA.criteria[0].label,
        weight: 100,
        score: null,
        contribution: null,
        state: 'unavailable',
      });
      expect(host.querySelector('[data-metric="quality"]')).toBeNull();
      expect(fixture.componentInstance.gradingFeedback().published?.content.summary).toBe(
        WIRE_FEEDBACK.content.summary,
      );
      // The rows are the criteria of the grade and carry their explanation, so the list is not repeated.
      expect(fixture.componentInstance.criteriaInTable()).toBe(true);
      expect(host.querySelector('#grading-criteria-title')).toBeNull();
      expect(text()).not.toContain(WIRE_DRAFT.content.summary);
      expect(fixture.componentInstance.gradingFeedback().draft).toBeNull();
    });

    it('keeps the table, and not the repeated technical block, alongside a publication', async () => {
      await openReady();
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: null },
      });
      expect(fixture.componentInstance.breakdown()?.kind).toBe('dimensions');
      expect(text()).not.toContain('practicalReview.technical.evaluatedAt');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-grading-feedback'),
      ).not.toBeNull();
      expect(fixture.componentInstance.gradingFeedback().published?.content.summary).toBe(
        WIRE_FEEDBACK.content.summary,
      );
    });

    it('keeps mixed criteria and resolves missing labels from the pinned rubric', async () => {
      await openReady(
        [],
        review({
          criteria: [
            {
              criterion_id: 'tests',
              label: 'Tests',
              source: 'DETERMINISTIC',
              score: 0,
              contribution: 0,
              weight: 50,
            },
            {
              criterion_id: 'code_quality',
              label: null,
              source: 'NON_DETERMINISTIC',
              score: 80,
              contribution: 40,
              weight: 50,
            },
          ],
        }),
      );
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: null },
      });
      const rows = fixture.componentInstance.breakdown()?.rows;
      expect(rows).toHaveLength(2);
      expect(rows?.[0]).toMatchObject({ label: 'Tests', score: 0, contribution: 0 });
      expect(rows?.[1]).toMatchObject({
        label: WIRE_CRITERIA.criteria[0].label,
        weight: 50,
        score: 80,
        contribution: 40,
      });
      expect(fixture.componentInstance.gradingFeedback().published?.content.comments[0].body).toBe(
        WIRE_FEEDBACK.content.comments[0].body,
      );
    });

    it('shows the explanation the teacher edited, not the original Motor kept', async () => {
      await openReady(
        [],
        review({
          criteria: [
            {
              criterion_id: 'code_quality',
              label: 'Calidad de código',
              source: 'NON_DETERMINISTIC',
              score: 80,
              contribution: 80,
              weight: 100,
              feedback: 'Texto original de Motor.',
            },
          ],
        }),
      );
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: {
          published: {
            ...WIRE_FEEDBACK,
            teacher_modified: true,
            content: {
              ...WIRE_FEEDBACK.content,
              criteria: [
                { criterion_id: 'code_quality', feedback: 'Texto editado por el docente.' },
              ],
            },
          },
          draft: null,
        },
      });

      expect(fixture.componentInstance.breakdown()?.rows[0].feedback).toBe(
        'Texto editado por el docente.',
      );
      expect(fixture.componentInstance.criteriaInTable()).toBe(true);
      expect(text()).toContain('Texto editado por el docente.');
      expect(text()).not.toContain('Texto original de Motor.');
    });

    it('shows the criterion explanations in the student view when the table carries another text', async () => {
      await openReady();
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: null },
      });

      expect(fixture.componentInstance.criteriaInTable()).toBe(false);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-grading-feedback'),
      ).not.toBeNull();
    });

    it('shows loading, failure and retry for pinned names without hiding result rows', async () => {
      await openReady([], review({ criteria: [{ criterion_id: 'code_quality', score: 80 }] }));
      await answerStudentDelivery();
      fixture.componentInstance.selectTab('review');
      await tick();
      http.expectOne(STUDENT_REVIEWS).flush({ published: [], draft: null });
      http
        .match(PRACTICAL('a1', 'ai-evaluation'))
        .forEach(request => request.flush({}, { status: 404, statusText: 'Not found' }));
      const spinner = (fixture.nativeElement as HTMLElement).querySelector(
        'generic-spinner [role="status"]',
      );
      expect(spinner?.getAttribute('aria-label')).toBe('practicalReview.breakdown.loading');
      http.expectOne(CRITERIA).flush({}, { status: 503, statusText: 'Unavailable' });
      await tick();
      expect(text()).toContain('practicalReview.breakdown.labelsFailed');
      expect(fixture.componentInstance.breakdown()?.rows[0].label).toBe('code_quality');
      fixture.componentInstance.llmCriteria.reload();
      await tick();
      http.expectOne(CRITERIA).flush(WIRE_CRITERIA);
      await tick();
      expect(fixture.componentInstance.breakdown()?.rows[0].label).toBe(
        WIRE_CRITERIA.criteria[0].label,
      );
    });

    it('shows explicit absence when neither published criteria nor dimension results exist', async () => {
      await openReady(
        [],
        review({}, { correction_id: null, correction: null, feedback_state: 'NOT_CORRECTED' }),
      );
      await answerStudentDelivery();
      await openReviewTab({ published: [], draft: null, grading_feedback: null });
      expect(text()).toContain('practicalReview.breakdown.unavailable');
      expect(fixture.debugElement.query(By.directive(ResultBreakdownComponent))).toBeNull();
    });

    it('never builds student rows or narrative from an unpublished draft', async () => {
      await openReady(
        [],
        review({}, { correction_id: null, correction: null, feedback_state: 'NOT_CORRECTED' }),
      );
      await answerStudentDelivery();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: null, draft: WIRE_DRAFT },
      });
      expect(fixture.componentInstance.breakdown()).toBeNull();
      expect(text()).not.toContain(WIRE_DRAFT.content.summary);
      expect(fixture.debugElement.query(By.directive(GradingFeedbackComponent))).toBeNull();
    });

    it('keeps the student honest when there is no publication yet', async () => {
      await openReady();
      await answerStudentDelivery();
      await openReviewTab({ published: [], draft: null, grading_feedback: null });

      expect(text()).not.toContain('Devolución automática');
      expect(text()).not.toContain('Borrador sin publicar');
    });

    it('offers the teacher no draft on an attempt without automatic feedback', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      await openReviewTab({ published: [], draft: null, grading_feedback: null });

      expect(text()).not.toContain('Devolución automática');
      expect(fixture.debugElement.query(By.directive(GradingFeedbackComponent))).toBeNull();
    });

    it('shows the teacher the publication and the private draft, with its actions', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: {
          published: { ...WIRE_FEEDBACK, teacher_modified: true },
          draft: WIRE_DRAFT,
        },
      });

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-grading-feedback'),
      ).not.toBeNull();
      expect(fixture.componentInstance.gradingFeedback().published?.teacherModified).toBe(true);
      expect(fixture.componentInstance.gradingFeedback().draft?.content.summary).toBe(
        WIRE_DRAFT.content.summary,
      );
    });

    it('opens the teacher draft when asked', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: null },
      });

      fixture.componentInstance.openFeedbackDraft();

      const request = http.expectOne(`${TEACHER_REVIEWS}/grading-feedback/draft`);
      expect(request.request.method).toBe('POST');
      request.flush(WIRE_DRAFT);
      await answerReload();
    });

    it('saves the private edits and publishes them in order', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: WIRE_DRAFT },
      });

      fixture.componentInstance.saveFeedback({
        edit: { summary: 'Otro resumen' },
        publish: true,
      });

      const save = http.expectOne(`${TEACHER_REVIEWS}/grading-feedback/draft`);
      expect(save.request.method).toBe('PATCH');
      expect(save.request.body).toEqual({ summary: 'Otro resumen' });
      save.flush(WIRE_DRAFT);

      const publish = http.expectOne(`${TEACHER_REVIEWS}/grading-feedback/draft/publish`);
      expect(publish.request.method).toBe('POST');
      publish.flush(WIRE_FEEDBACK);
      await answerReload();
    });

    it('publishes without a patch when the draft carries no text changes', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: WIRE_DRAFT },
      });

      fixture.componentInstance.saveFeedback({ edit: {}, publish: true });

      http.expectNone(`${TEACHER_REVIEWS}/grading-feedback/draft`);
      http.expectOne(`${TEACHER_REVIEWS}/grading-feedback/draft/publish`).flush(WIRE_FEEDBACK);
      await answerReload();
    });

    it('discards the private draft without changing the publication', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: WIRE_DRAFT },
      });

      fixture.componentInstance.discardFeedbackDraft();

      const request = http.expectOne(`${TEACHER_REVIEWS}/grading-feedback/draft`);
      expect(request.request.method).toBe('DELETE');
      request.flush(null, { status: 204, statusText: 'No Content' });
      await answerReload();
    });

    it('keeps the failure of a feedback write for the panel', async () => {
      await openTeacher();
      await answerDelivery();
      await answerSummary();
      await answerName();
      await openReviewTab({
        published: [],
        draft: null,
        grading_feedback: { published: WIRE_FEEDBACK, draft: WIRE_DRAFT },
      });

      fixture.componentInstance.saveFeedback({ edit: { summary: 'x' }, publish: true });
      http
        .expectOne(`${TEACHER_REVIEWS}/grading-feedback/draft`)
        .flush({}, { status: 403, statusText: 'Forbidden' });

      expect(fixture.componentInstance.feedbackError()).toEqual({
        action: 'feedbackSave',
        kind: 'forbidden',
        fields: [],
      });
      expect(fixture.componentInstance.feedbackBusy()).toBe(false);
      await answerReload();
    });
  });

  describe('breadcrumb hierarchy', () => {
    let boundParentFactory: (() => ParentCrumb) | undefined;

    beforeEach(() => {
      boundParentFactory = undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        boundParentFactory = factory;
      });
    });

    it('provides course hierarchy with student breakdown crumb without catalog reference', async () => {
      await open(
        { challengeId: 'c1', cohortId: 'cohort-1', studentId: 'student-1' },
        { reviewMode: 'teacher' },
      );
      http.expectOne(REVIEW('a1')).flush(review(DELIVERED));
      await answerTeacherReads();
      await answerDelivery();
      await answerSummary();
      await answerName([{ userId: 'student-1', fullName: 'Ana Gómez' }]);

      await tick();

      expect(boundParentFactory).toBeDefined();
      const crumbs = boundParentFactory?.();
      expect(crumbs).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programación IV', path: '/courses/cohort-1/general' },
        { label: 'Ana Gómez', path: '/courses/cohort-1/grades?studentId=student-1&challengeId=c1' },
      ]);
      expect(JSON.stringify(crumbs)).not.toContain('/challenges');
    });

    it('provides course hierarchy with tracking crumb without catalog reference', async () => {
      await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
      http.expectOne(REVIEW('a1')).flush(review(DELIVERED));
      await answerTeacherReads();
      await answerDelivery();
      await answerSummary();
      await answerName();

      expect(boundParentFactory).toBeDefined();
      const crumbs = boundParentFactory?.();
      expect(crumbs).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programación IV', path: '/courses/cohort-1/general' },
        {
          label: 'practicalReview.teacher.crumbTracking',
          path: '/challenges/c1/tracking?cohortId=cohort-1',
        },
      ]);
      expect(JSON.stringify(crumbs)).not.toContain('"/challenges"');
    });

    it('provides course hierarchy with student my-attempts crumb for student from course', async () => {
      await open({ courseId: 'cohort-1' });
      http.expectOne(REVIEW('a1')).flush(review({ course_id: 'cohort-1' }));
      await answerList();
      await answerDelivery();

      expect(boundParentFactory).toBeDefined();
      const crumbs = boundParentFactory?.();
      expect(crumbs).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programación IV', path: '/courses/cohort-1/general' },
        { label: 'Mis intentos', path: '/courses/cohort-1/progress/attempts' },
      ]);
    });

    it('returns null for student without course to keep default my-attempts route crumb', async () => {
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ course_id: null }));
      await answerList();
      await answerDelivery();

      expect(boundParentFactory).toBeDefined();
      expect(boundParentFactory?.()).toBeNull();
    });

    it('provides Cursos crumb as fallback when no cohort is known, never referencing catalog', async () => {
      await open({}, { reviewMode: 'teacher' });
      http.expectOne(REVIEW('a1')).flush(review({ course_id: null }));
      await tick();
      await answerDelivery();
      http
        .expectOne(req => req.url.endsWith('/evidence/summary'))
        .flush({ ...summaryBody(), courseCohortId: null });
      await tick();

      expect(boundParentFactory).toBeDefined();
      const crumbs = boundParentFactory?.();
      expect(crumbs).toEqual([{ label: 'Mis cursos', path: '/courses' }]);
      expect(JSON.stringify(crumbs)).not.toContain('/challenges');
    });
  });

  describe('life-outcome feedback gating', () => {
    it('keeps grade, corrections, and summary hidden while PENDING and reveals them together on CONFIRMED_NO_LOSS', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      deferLifeOutcome = true;
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ score: 85, verdict: 'PASSED' }));
      await answerList([listRow('a1', 1, 85)]);

      const pendingReq = http.expectOne(LIFE_OUTCOME('a1'));
      expect(fixture.componentInstance.view()).toBe('lifePending');
      expect(text()).toContain('practicalReview.states.lifePending.title');
      expect(text()).not.toContain('practicalReview.outcome.verdict.passed');
      expect(text()).not.toContain('85');
      expect(text()).not.toContain('practicalReview.resultBreakdown.found');
      http.expectNone(PRACTICAL('a1', 'submission'));

      pendingReq.flush({
        attempt_id: 'a1',
        status: 'PENDING',
        life_delta: null,
        reason: 'HOLD_IN_FLIGHT',
        result_revision: 1,
        confirmed_at: null,
      });
      await tick();

      expect(fixture.componentInstance.view()).toBe('lifePending');
      expect(text()).not.toContain('practicalReview.outcome.verdict.passed');
      expect(text()).not.toContain('85');

      vi.advanceTimersByTime(600);
      await tick();

      http.expectOne(LIFE_OUTCOME('a1')).flush({
        attempt_id: 'a1',
        status: 'CONFIRMED_NO_LOSS',
        life_delta: 0,
        reason: 'PASSED',
        result_revision: 1,
        confirmed_at: '2026-10-09T12:00:01Z',
      });
      await tick();

      expect(fixture.componentInstance.view()).toBe('ready');
      expect(text()).toContain('practicalReview.outcome.verdict.passed');
      expect(text()).toContain('85');
      expect(text()).toContain('attemptRewards.lifeKept');
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('keeps feedback hidden while PENDING and reveals grade, corrections, and life lost together on CONFIRMED_LOSS', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      deferLifeOutcome = true;
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ score: 40, verdict: 'FAILED' }));
      await answerList([listRow('a1', 1, 40)]);

      http.expectOne(LIFE_OUTCOME('a1')).flush({
        attempt_id: 'a1',
        status: 'PENDING',
        life_delta: null,
        reason: 'HOLD_IN_FLIGHT',
        result_revision: 1,
        confirmed_at: null,
      });
      await tick();

      expect(fixture.componentInstance.view()).toBe('lifePending');
      expect(text()).not.toContain('practicalReview.outcome.verdict.failed');
      expect(text()).not.toContain('40');

      vi.advanceTimersByTime(600);
      await tick();

      http.expectOne(LIFE_OUTCOME('a1')).flush({
        attempt_id: 'a1',
        status: 'CONFIRMED_LOSS',
        life_delta: -1,
        reason: 'ATTEMPT_FAILED',
        result_revision: 1,
        confirmed_at: '2026-10-09T12:00:02Z',
      });
      await tick();

      expect(fixture.componentInstance.view()).toBe('ready');
      expect(text()).toContain('practicalReview.outcome.verdict.failed');
      expect(text()).toContain('40');
      expect(text()).toContain('attemptRewards.lifeLost');
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('renders FAILED without hold or rewards_suppressed when explicitly confirmed with zero life_delta', async () => {
      lifeOutcomeBody = {
        attempt_id: 'a1',
        status: 'CONFIRMED_NO_LOSS',
        life_delta: 0,
        reason: 'REWARDS_SUPPRESSED',
        result_revision: 1,
        confirmed_at: '2026-10-09T12:00:00Z',
      };
      await openReady([listRow('a1', 1, 30)], review({ verdict: 'FAILED', score: 30 }));

      expect(fixture.componentInstance.view()).toBe('ready');
      expect(text()).toContain('practicalReview.outcome.verdict.failed');
      expect(text()).toContain('attemptRewards.lifeKept');
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('does not expose partial feedback on HTTP error or unknown historical attempt (404) and recovers on retry', async () => {
      lifeOutcomeFailure = { status: 404, statusText: 'Not Found' };
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ score: 90, verdict: 'PASSED' }));
      await answerList([listRow('a1', 1, 90)]);
      await tick();

      expect(fixture.componentInstance.view()).toBe('lifeUnconfirmed');
      expect(text()).toContain('practicalReview.states.lifeUnconfirmed.title');
      expect(text()).not.toContain('practicalReview.outcome.verdict.passed');
      expect(text()).not.toContain('90');
      expect(fixture.componentInstance.canRetryLife()).toBe(true);

      lifeOutcomeFailure = undefined;
      lifeOutcomeBody = {
        attempt_id: 'a1',
        status: 'CONFIRMED_NO_LOSS',
        life_delta: 0,
        reason: 'NO_HOLD',
        result_revision: 1,
        confirmed_at: '2026-10-09T12:00:05Z',
      };
      fixture.componentInstance.retryLifeOutcome();
      await tick();

      expect(fixture.componentInstance.view()).toBe('ready');
      expect(text()).toContain('practicalReview.outcome.verdict.passed');
      expect(text()).toContain('90');
      expect(text()).toContain('attemptRewards.lifeKept');
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('rejects contradictory life_delta or unknown status without exposing feedback', async () => {
      lifeOutcomeBody = {
        attempt_id: 'a1',
        status: 'CONFIRMED_NO_LOSS',
        life_delta: -1,
        reason: 'CONTRADICTORY',
        result_revision: 1,
        confirmed_at: '2026-10-09T12:00:00Z',
      };
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ score: 75, verdict: 'PASSED' }));
      await answerList([listRow('a1', 1, 75)]);
      await tick();

      expect(fixture.componentInstance.view()).toBe('lifeUnconfirmed');
      expect(text()).not.toContain('practicalReview.outcome.verdict.passed');
      expect(text()).not.toContain('75');
      expect(fixture.componentInstance.canRetryLife()).toBe(false);
    });

    it('withholds feedback when life-outcome result_revision does not match a rectified result until the new revision confirms', async () => {
      deferLifeOutcome = true;
      await open();
      http
        .expectOne(REVIEW('a1'))
        .flush(review({ score: 80, verdict: 'PASSED', rectification: { result_revision: 2 } }));
      await answerList([listRow('a1', 1, 80)]);

      // First response carries stale revision 1
      http.expectOne(LIFE_OUTCOME('a1')).flush({
        attempt_id: 'a1',
        status: 'CONFIRMED_LOSS',
        life_delta: -1,
        reason: 'ATTEMPT_FAILED',
        result_revision: 1,
        confirmed_at: '2026-10-09T12:00:00Z',
      });
      await tick();

      expect(fixture.componentInstance.view()).toBe('lifePending');
      expect(text()).not.toContain('80');

      // Retry manually with the updated revision 2
      deferLifeOutcome = false;
      lifeOutcomeBody = {
        attempt_id: 'a1',
        status: 'CONFIRMED_NO_LOSS',
        life_delta: 0,
        reason: 'REVERSED',
        result_revision: 2,
        confirmed_at: '2026-10-09T12:01:00Z',
      };
      fixture.componentInstance.retryLifeOutcome();
      await tick();

      expect(fixture.componentInstance.view()).toBe('ready');
      expect(text()).toContain('80');
      expect(text()).toContain('attemptRewards.lifeKept');
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });
  });

  describe('navigation between the attempts of the challenge', () => {
    const history = (): unknown[] => [
      motor({ attempt_id: 'a0', attempt_number: 1 }),
      motor({ attempt_id: 'a1', attempt_number: 2 }),
      motor({ attempt_id: 'a2', attempt_number: 3 }),
    ];

    /** The teacher opens a1 with the history of the student in hand. */
    const openWithHistory = async (rows: unknown[] = history(), number = 2): Promise<void> => {
      await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
      http.expectOne(REVIEW('a1')).flush(review({ ...DELIVERED, attempt_number: number }));
      await answerTeacherReads(rows);
      await tick();
      await answerDelivery();
      await answerSummary();
      await answerName();
      await tick();
    };

    const arrows = (): HTMLAnchorElement[] =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>(
          '.attempt-navigation a',
        ),
      );
    /** Whether each arrow is dimmed for the screen reader (no neighbour in that direction). */
    const dimmed = (): boolean[] => arrows().map(arrow => arrow.ariaDisabled === 'true');

    it('shows the arrow, the number of the attempt and the arrow, like the student view', async () => {
      await openWithHistory();

      const group = (fixture.nativeElement as HTMLElement).querySelector('.attempt-navigation');
      expect(group?.querySelectorAll('a').length).toBe(2);
      expect(group?.querySelector('span')).not.toBeNull();
      expect(fixture.componentInstance.attemptNavigation().number).toBe(2);
      expect(dimmed()).toEqual([false, false]);
      expect(arrows().map(arrow => arrow.getAttribute('href') !== null)).toEqual([true, true]);
    });

    it('disables the previous arrow on the first attempt', async () => {
      await openWithHistory(
        [
          motor({ attempt_id: 'a1', attempt_number: 1 }),
          motor({ attempt_id: 'a2', attempt_number: 2 }),
        ],
        1,
      );

      expect(dimmed()).toEqual([true, false]);
      expect(arrows()[0].getAttribute('href')).toBeNull();
    });

    it('disables the next arrow on the last attempt', async () => {
      await openWithHistory([
        motor({ attempt_id: 'a0', attempt_number: 1 }),
        motor({ attempt_id: 'a1', attempt_number: 2 }),
      ]);

      expect(dimmed()).toEqual([false, true]);
      expect(arrows()[1].getAttribute('href')).toBeNull();
    });

    it('disables both arrows when the challenge has a single attempt', async () => {
      await openWithHistory([motor({ attempt_id: 'a1', attempt_number: 1 })], 1);

      expect(dimmed()).toEqual([true, true]);
      expect(fixture.componentInstance.attemptNavigation().number).toBe(1);
    });

    it('keeps the arrows in the tab order at the ends, so the keyboard focus is not lost', async () => {
      await openWithHistory([motor({ attempt_id: 'a1', attempt_number: 1 })], 1);

      expect(arrows().map(arrow => arrow.tabIndex)).toEqual([0, 0]);
      expect(arrows().map(arrow => arrow.getAttribute('role'))).toEqual(['link', 'link']);
    });
  });

  describe('pending corrections bar', () => {
    const pending = (id: string): PendingCorrection => ({
      attemptId: id,
      challengeId: 'c1',
      challengeTitle: 'Sorting',
      contentType: 'PRACTICAL',
      studentId: 'student-1',
      studentName: 'Ana',
      attemptNumber: 1,
      submittedAt: null,
    });
    const scope = { cohortId: 'cohort-1', challenges: [], students: new Map<string, string>() };
    const bar = (): Element | null =>
      (fixture.nativeElement as HTMLElement).querySelector('app-pending-correction-bar nav');

    const answerTeacherScreen = async (): Promise<void> => {
      await answerDelivery();
      await answerSummary();
      await answerName();
      await tick();
    };

    beforeEach(() => {
      TestBed.overrideProvider(PendingCorrectionsService, {
        useValue: {
          load: () => of({ items: [pending('a1'), pending('a2')], failedChallenges: 0 }),
        },
      });
    });

    it('is not shown when the teacher did not come from the pending list', async () => {
      await openTeacher();
      await answerTeacherScreen();

      expect(bar()).toBeNull();
    });

    it('is shown to the teacher for an attempt of the pending list', async () => {
      await openTeacher();
      await answerTeacherScreen();

      TestBed.inject(PendingCorrectionQueue).start(scope, [pending('a1'), pending('a2')]);
      await tick();

      expect(bar()).not.toBeNull();
    });

    it('is not shown for an attempt that is not in the pending list', async () => {
      await openTeacher();
      await answerTeacherScreen();

      TestBed.inject(PendingCorrectionQueue).start(scope, [pending('a8'), pending('a9')]);
      await tick();

      expect(bar()).toBeNull();
    });

    it('is never shown to a student, even with a queue in progress', async () => {
      await openReady();

      TestBed.inject(PendingCorrectionQueue).start(scope, [pending('a1'), pending('a2')]);
      fixture.detectChanges();

      expect(bar()).toBeNull();
      // The delivery read the page starts once it has rendered again; answer it for the verify.
      http
        .match(PRACTICAL('a1', 'submission'))
        .forEach(request => request.flush({ attempt_id: 'a1', files_available: true }));
    });
  });

  describe('summary XP bar navigation and availability', () => {
    const detailedPatch: Record<string, unknown> = {
      experience: 190,
      max_experience: 250,
      experience_breakdown: {
        total_awarded: 190,
        rows: [{ row_id: 'dimension-CORRECTNESS', xp_awarded: 140 }],
        modifiers: [{ type: 'ITEM_XP_BOOST', effect: 'XP_BOOST', multiplier: 1.5, bonus_xp: 50 }],
      },
      technical_detail: {
        kind: 'EVALUATED',
        dimension_results: [
          {
            dimension: 'CORRECTNESS',
            weight: 100,
            score: 100,
            minimum: 60,
            below_minimum: false,
            contribution: 100,
          },
        ],
      },
    };
    const detailedReview = (): Record<string, unknown> => review(detailedPatch);

    const flushReviewReads = (): void => {
      http
        .match(PRACTICAL('a1', 'submission'))
        .forEach(request => request.flush({ attempt_id: 'a1', files_available: true }));
      http
        .match(req => req.url.endsWith('/ai-evaluation'))
        .forEach(req => req.flush({}, { status: 404, statusText: 'Not Found' }));
      http
        .match(req => req.url.endsWith('/code-reviews/published'))
        .forEach(req => req.flush({}, { status: 404, statusText: 'Not Found' }));
    };

    it('navigates from Summary active criterion label to Review tab and focuses the criterion row', async () => {
      await openReady([], detailedReview());
      const host = fixture.nativeElement as HTMLElement;
      const fill = host.querySelector<HTMLElement>('app-xp-bar.summary-xp-bar .bar-fill');
      expect(fill?.style.width).toBe('76%');

      const criterionSegment = host.querySelector<HTMLButtonElement>(
        'app-xp-bar.summary-xp-bar .segment:not(.is-boost)',
      );
      criterionSegment?.dispatchEvent(new FocusEvent('focus'));
      fixture.detectChanges();

      host
        .querySelector<HTMLButtonElement>('app-xp-bar.summary-xp-bar .bar-active-trigger')
        ?.click();
      await tick();

      expect(fixture.componentInstance.activeTab()).toBe('review');
      const rowToggle = host.querySelector<HTMLButtonElement>(
        'app-result-outcome tr[data-row-id="CORRECTNESS"] button.row-toggle',
      );
      expect(rowToggle).not.toBeNull();
      expect(document.activeElement).toBe(host.querySelector('app-result-breakdown table'));

      flushReviewReads();
    });

    it('navigates from Summary active boost label to Review tab and focuses the boost entry', async () => {
      await openReady([], detailedReview());
      const host = fixture.nativeElement as HTMLElement;

      const boostSegment = host.querySelector<HTMLButtonElement>(
        'app-xp-bar.summary-xp-bar .segment.is-boost',
      );
      boostSegment?.dispatchEvent(new FocusEvent('focus'));
      fixture.detectChanges();

      host
        .querySelector<HTMLButtonElement>('app-xp-bar.summary-xp-bar .bar-active-trigger')
        ?.click();
      await tick();

      expect(fixture.componentInstance.activeTab()).toBe('review');
      const boostEl = host.querySelector<HTMLElement>(
        'app-result-outcome .boost[data-boost-id="item-xp-boost"]',
      );
      expect(boostEl).not.toBeNull();
      expect(document.activeElement).toBe(boostEl);

      flushReviewReads();
    });

    it('offers no inert link and explains unavailability when Review destination does not exist', async () => {
      await openTeacher({ ...detailedPatch, submitted_at: null });
      await answerSummary();
      await answerName();
      http
        .match(PRACTICAL('a1', 'submission'))
        .forEach(req => req.flush({ attempt_id: 'a1', files_available: false }));
      const host = fixture.nativeElement as HTMLElement;

      const segment = host.querySelector<HTMLButtonElement>('app-xp-bar.summary-xp-bar .segment');
      segment?.dispatchEvent(new FocusEvent('focus'));
      fixture.detectChanges();

      expect(host.querySelector('app-xp-bar.summary-xp-bar .bar-active-trigger')).toBeNull();
      expect(
        host.querySelector('app-xp-bar.summary-xp-bar .bar-active-static')?.textContent,
      ).toContain('practicalReview.outcome.bar.detailUnavailable');
    });

    it('navigates directly from Summary segment click to Review tab and focuses the criterion row', async () => {
      await openReady([], detailedReview());
      const host = fixture.nativeElement as HTMLElement;

      host
        .querySelector<HTMLButtonElement>('app-xp-bar.summary-xp-bar .segment:not(.is-boost)')
        ?.click();
      await tick();

      expect(fixture.componentInstance.activeTab()).toBe('review');
      const rowToggle = host.querySelector<HTMLButtonElement>(
        'app-result-outcome tr[data-row-id="CORRECTNESS"] button.row-toggle',
      );
      expect(rowToggle).not.toBeNull();
      expect(document.activeElement).toBe(host.querySelector('app-result-breakdown table'));

      flushReviewReads();
    });
  });

  describe('economic-breakdown integration', () => {
    const accountingBreakdown = (
      overrides: Record<string, unknown> = {},
    ): Record<string, unknown> => ({
      attempt_id: 'a1',
      source: 'ACCOUNTING',
      result_revision: 1,
      settlement_status: 'SETTLED',
      reversed: false,
      lives: { status: 'CONFIRMED', net_life_delta: 0, life_reason: 'PASSED' },
      coins: { status: 'CONFIRMED', net_amount: 15 },
      items: {
        status: 'CONFIRMED',
        summary: [
          {
            item_instance_id: 'coin-1',
            item_name: 'Golden boost',
            item_type: 'BOOST_COINS',
            item_effect: 'BOOST_COINS',
            icon_shape: 2,
            icon_variant: 'azure',
            net_charges_spent: 1,
            remaining_uses_after: 0,
            max_charges: 1,
          },
        ],
        entries: [],
      },
      account_now: {
        observed_at: '2026-10-09T12:00:00Z',
        current_lives: 4,
        reserved_lives: 0,
        max_lives: 5,
        total_balance: 115,
      },
      ...overrides,
    });

    it('reads coins, items, life outcome, and current lives from ACCOUNTING breakdown with zero legacy calls', async () => {
      economicBreakdownBody = accountingBreakdown();
      await openReady(
        [],
        review({
          coins: 999,
          reserved_items: [{ item_instance_id: 'coin-1', item_effect: 'BOOST_COINS' }],
          consumed_item_ids: ['coin-1'],
        }),
      );
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();

      http.expectNone(LIFE_OUTCOME('a1'));
      // No Accounting read at all (movements, inventory or account), whatever its query string.
      http.expectNone(req => req.url.includes('/accounting/'));

      expect(fixture.componentInstance.view()).toBe('ready');
      expect(fixture.componentInstance.coins()).toBe(15);
      expect(fixture.componentInstance.earnedCoins()).toBe('+15');
      expect(fixture.componentInstance.consumedItems()?.map(item => item.name)).toEqual([
        'Golden boost',
      ]);
      expect(text()).toContain('4 / 5');
      expect(text()).toContain('attemptRewards.lifeKept');
    });

    it('shows coins unavailable for UNKNOWN coins (never 0) and U+2212 for negative coins', async () => {
      economicBreakdownBody = accountingBreakdown({
        coins: { status: 'UNKNOWN', net_amount: null },
      });
      await openReady([], review({ coins: 0 }));
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();

      const coinsText = (): string =>
        (fixture.nativeElement as HTMLElement)
          .querySelector('.earned-coins')
          ?.textContent?.replace(/\s+/g, ' ')
          .trim() ?? '';

      expect(fixture.componentInstance.coins()).toBeNull();
      expect(coinsText()).toContain('attemptResult.reward.coins.unavailable');
      expect(coinsText()).not.toContain('0');

      economicBreakdownBody = accountingBreakdown({
        coins: { status: 'CONFIRMED', net_amount: -5 },
      });
      fixture.componentInstance.retryLifeOutcome();
      await tick();

      expect(fixture.componentInstance.coins()).toBe(-5);
      expect(fixture.componentInstance.earnedCoins()).toBe('−5');
      expect(coinsText()).toContain('−5');
    });

    it('falls back to legacy endpoints on breakdown 404', async () => {
      economicBreakdownFailure = { status: 404, statusText: 'Not Found' };
      await openReady([], review({ coins: 25 }));
      http
        .expectOne(PRACTICAL('a1', 'submission'))
        .flush({ attempt_id: 'a1', files_available: true });
      await tick();

      expect(fixture.componentInstance.view()).toBe('ready');
      expect(fixture.componentInstance.coins()).toBe(25);
      expect(fixture.componentInstance.earnedCoins()).toBe('+25');
      http
        .match(req => req.url === '/api/accounting/courses/course/accounts/me')
        .forEach(req => req.flush({ currentLives: 3, maxLives: 5 }));
    });

    it('shows lifeUnconfirmed on UNAVAILABLE breakdown and polls breakdown while PENDING_CLOSURE', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      deferEconomicBreakdown = true;
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ score: 85, verdict: 'PASSED' }));
      await answerList([listRow('a1', 1, 85)]);

      http.expectOne(ECONOMIC_BREAKDOWN('a1')).flush({
        attempt_id: 'a1',
        source: 'PENDING_CLOSURE',
        result_revision: 1,
        settlement_status: 'PENDING',
        reversed: null,
        lives: { status: 'PENDING', net_life_delta: null, life_reason: null },
        coins: { status: 'PENDING', net_amount: null },
        items: { status: 'PENDING', summary: null, entries: null },
        account_now: null,
      });
      await tick();

      expect(fixture.componentInstance.view()).toBe('lifePending');
      http.expectNone(LIFE_OUTCOME('a1'));

      vi.advanceTimersByTime(600);
      await tick();

      http.expectOne(ECONOMIC_BREAKDOWN('a1')).flush({
        attempt_id: 'a1',
        source: 'UNAVAILABLE',
        result_revision: 1,
        settlement_status: null,
        reversed: null,
        lives: null,
        coins: null,
        items: null,
        account_now: null,
      });
      await tick();

      expect(fixture.componentInstance.view()).toBe('lifeUnconfirmed');
      expect(fixture.componentInstance.canRetryLife()).toBe(true);
    });

    it('opens the review when lives are confirmed and only coins stay pending, and keeps reading them', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      deferEconomicBreakdown = true;
      await open();
      http.expectOne(REVIEW('a1')).flush(review({ score: 85, verdict: 'PASSED' }));
      await answerList([listRow('a1', 1, 85)]);

      // Lives settled, coins not: the breakdown read gives up on the pending coins with a timeout.
      const coinsPending = accountingBreakdown({ coins: { status: 'PENDING', net_amount: null } });
      for (const delay of [0, 500, 1000, 1500, 2000, 3000]) {
        vi.advanceTimersByTime(delay);
        await tick();
        http.expectOne(ECONOMIC_BREAKDOWN('a1')).flush(coinsPending);
        await tick();
      }

      const page = fixture.componentInstance;
      expect(page.view()).toBe('ready');
      expect(page.lifeOutcomeState()?.kind).toBe('confirmed');
      expect(page.coinsStatus()).toBe('PENDING');
      expect(text()).toContain('attemptResult.reward.confirming');
      http.expectNone(LIFE_OUTCOME('a1'));

      // The open review keeps reading the breakdown, and stays on screen meanwhile.
      vi.advanceTimersByTime(5000);
      await tick();
      expect(page.view()).toBe('ready');
      http.expectOne(ECONOMIC_BREAKDOWN('a1')).flush(accountingBreakdown());
      await tick();

      expect(page.view()).toBe('ready');
      expect(page.coins()).toBe(15);
      expect(page.earnedCoins()).toBe('+15');
      http
        .match(PRACTICAL('a1', 'submission'))
        .forEach(req => req.flush({ attempt_id: 'a1', files_available: true }));
    });

    it('never requests economic-breakdown in teacher mode', async () => {
      await open({ challengeId: 'c1', cohortId: 'cohort-1' }, { reviewMode: 'teacher' });
      http.expectOne(REVIEW('a1')).flush(review({ coins: 10 }));
      await tick();

      http.expectNone(ECONOMIC_BREAKDOWN('a1'));
      http.expectNone(LIFE_OUTCOME('a1'));
      expect(fixture.componentInstance.view()).toBe('ready');
      expect(fixture.componentInstance.coins()).toBe(10);
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });
  });

  describe('criterion and dimension grade rectification', () => {
    const ADJUSTMENTS = (id = 'a1'): string =>
      `/api/practical-challenge/assessment/attempts/${id}/grade-adjustments`;

    const flushBackgroundTeacherReads = (id = 'a1'): void => {
      http
        .match(
          req =>
            req.url !== REVIEW(id) &&
            req.url !== ADJUSTMENTS(id) &&
            !req.url.includes('/attempts?courseId='),
        )
        .forEach(req => {
          if (req.cancelled) return;
          const url = req.request.url;
          if (url.endsWith('/code-reviews')) {
            req.flush({
              published: [
                {
                  review_id: 'rev-pub-1',
                  submission_sha: 'b'.repeat(40),
                  reviewer_id: 't1',
                  state: 'PUBLISHED',
                  summary: 'ok',
                  created_at: '2026-10-09T12:00:00Z',
                  updated_at: '2026-10-09T12:00:00Z',
                  published_at: '2026-10-09T12:00:00Z',
                  comments: [],
                },
              ],
              draft: null,
            });
            return;
          }
          if (url.endsWith('/regrades')) {
            req.flush({ regrades: [] });
            return;
          }
          if (url.includes('/progress?')) {
            req.flush({ content: [] });
            return;
          }
          if (url.endsWith('/submission')) {
            req.flush({ attempt_id: id, files_available: true });
            return;
          }
          req.flush({});
        });
    };

    const openTeacherReview = async (
      motorPatch: Record<string, unknown> = {},
      id = 'a1',
    ): Promise<void> => {
      await open(
        { challengeId: 'c1', cohortId: 'cohort-1', tab: 'review' },
        { reviewMode: 'teacher' },
      );
      http.expectOne(REVIEW(id)).flush(
        review({
          attempt_id: id,
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 1,
          score: 70,
          verdict: 'PASSED',
          ...motorPatch,
        }),
      );
      await tick();
      http
        .match(req => req.url.includes('/attempts?courseId='))
        .forEach(req => req.cancelled || req.flush([listRow(id, 1, 70)]));
      flushBackgroundTeacherReads(id);
      await tick();
      flushBackgroundTeacherReads(id);
      await tick();
    };

    it('sends criteria or dimensions payload with expectedRevision and codeReviewId without quality, and keeps global adjustGrade independent', async () => {
      await openTeacherReview({ result_revision: 2 });
      const page = fixture.componentInstance;
      page.selectTab('technical');
      await tick();
      flushBackgroundTeacherReads();
      http
        .match(ADJUSTMENTS('a1'))
        .forEach(req => req.flush({ attempt_id: 'a1', current_revision: 1, adjustments: [] }));
      await tick();

      page.rectifyGrade({
        reason: 'Ajuste de criterio',
        expectedRevision: 2,
        criteria: [{ criterionId: 'crit-1', score: 85 }],
      });

      const criteriaPost = http.expectOne(
        req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'),
      );
      const criteriaBody = criteriaPost.request.body as Record<string, unknown>;
      expect(criteriaBody).toEqual({
        reason: 'Ajuste de criterio',
        expected_revision: 2,
        criteria: [{ criterion_id: 'crit-1', score: 85 }],
        code_review_id: 'rev-pub-1',
      });
      expect(criteriaBody['quality']).toBeUndefined();
      expect(criteriaBody['dimensions']).toBeUndefined();

      // While busy, a second rectifyGrade call must not send a duplicate POST.
      page.rectifyGrade({
        reason: 'Duplicado',
        expectedRevision: 2,
        criteria: [{ criterionId: 'crit-1', score: 90 }],
      });
      http.expectNone(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'));

      criteriaPost.flush(
        { attempt_id: 'a1', grade_revision: 3, quality: 85 },
        { status: 201, statusText: 'Created' },
      );
      await tick();
      http.expectOne(REVIEW('a1')).flush(
        review({
          result_revision: 3,
          score: 85,
          rectification: {
            result_revision: 3,
            source_revision: 3,
            status: 'APPLIED',
            source_quality: 85,
            rectified_at: '2026-10-10T12:00:00Z',
            criteria: [],
          },
        }),
      );
      await tick();
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      await tick();

      // Dimensions variant
      page.rectifyGrade({
        reason: 'Ajuste de dimensión',
        expectedRevision: 3,
        dimensions: [{ dimension: 'CORRECTNESS', score: 95 }],
      });

      const dimPost = http.expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'));
      const dimBody = dimPost.request.body as Record<string, unknown>;
      expect(dimBody).toEqual({
        reason: 'Ajuste de dimensión',
        expected_revision: 3,
        dimensions: [{ dimension: 'CORRECTNESS', score: 95 }],
        code_review_id: 'rev-pub-1',
      });
      expect(dimBody['quality']).toBeUndefined();
      expect(dimBody['criteria']).toBeUndefined();

      // Global adjustGrade still works without expectedRevision or criteria
      page.adjustGrade({ quality: 99, reason: 'Global' });
      const globalPost = http.expectOne(
        req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'),
      );
      expect(globalPost.request.body).toEqual({
        quality: 99,
        reason: 'Global',
        code_review_id: 'rev-pub-1',
      });
      globalPost.flush({ attempt_id: 'a1', grade_revision: 4, quality: 99 });
      dimPost.flush({ attempt_id: 'a1', grade_revision: 4, quality: 95 });
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('polls Motor with cache invalidation ignoring old APPLIED until target gradeRevision is APPLIED, then increments reset once', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await openTeacherReview({
        result_revision: 2,
        rectification: {
          result_revision: 2,
          source_revision: 2,
          status: 'APPLIED',
          source_quality: 70,
          rectified_at: '2026-10-09T12:00:00Z',
        },
      });
      const page = fixture.componentInstance;

      page.rectifyGrade({
        reason: 'Subo criterio',
        expectedRevision: 2,
        criteria: [{ criterionId: 'crit-1', score: 90 }],
      });
      expect(page.rectificationBusy()).toBe(true);

      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush({ attempt_id: 'a1', grade_revision: 3, quality: 90 });
      await tick();

      // Immediate reload still sees old APPLIED (source_revision: 2 < 3)
      http.expectOne(REVIEW('a1')).flush(
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 2,
          score: 70,
          rectification: {
            result_revision: 2,
            source_revision: 2,
            status: 'APPLIED',
            source_quality: 70,
            rectified_at: '2026-10-09T12:00:00Z',
          },
        }),
      );
      await tick();

      expect(page.rectificationBusy()).toBe(true);
      expect(page.rectificationReset()).toBe(0);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="rectification-pending"]',
        ),
      ).not.toBeNull();

      // Next poll after 3s returns PENDING
      vi.advanceTimersByTime(3000);
      await tick();
      http.expectOne(REVIEW('a1')).flush(
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 2,
          score: 70,
          rectification: {
            result_revision: 2,
            source_revision: 2,
            status: 'PENDING',
            source_quality: 70,
            rectified_at: '2026-10-09T12:00:00Z',
          },
        }),
      );
      await tick();
      expect(page.rectificationBusy()).toBe(true);
      expect(page.rectificationReset()).toBe(0);

      // Next poll after 3s returns APPLIED with target source_revision: 3, updating score, XP, coins & breakdown
      vi.advanceTimersByTime(3000);
      await tick();
      http.expectOne(REVIEW('a1')).flush(
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 3,
          score: 90,
          experience: 180,
          coins: 45,
          experience_breakdown: {
            total_awarded: 180,
            rows: [{ row_id: 'dimension-CORRECTNESS', xp_awarded: 180 }],
            modifiers: [],
          },
          rectification: {
            result_revision: 3,
            source_revision: 3,
            status: 'APPLIED',
            source_quality: 90,
            rectified_at: '2026-10-10T12:00:00Z',
            criteria: [
              {
                kind: 'DIMENSION',
                criterion_id: 'CORRECTNESS',
                weight: 100,
                effective_weight: 100,
                score: 90,
                contribution: 90,
                not_applicable: false,
              },
            ],
          },
        }),
      );
      await tick();

      expect(page.rectificationBusy()).toBe(false);
      expect(page.acknowledgedScores()?.seq).toBeGreaterThan(0);
      expect(page.expectedResultRevision()).toBe(3);
      expect(page.current()?.score).toBe(90);
      expect(page.current()?.experience).toBe(180);
      expect(page.coins()).toBe(45);

      const outcome = fixture.debugElement.query(By.directive(ResultOutcomeComponent))
        .componentInstance as ResultOutcomeComponent;
      expect(outcome.score()).toBe(90);
      expect(outcome.experience()).toBe(180);
      expect(outcome.coins()).toBe(45);
      expect(outcome.resultText()).toBe('90');
      expect(outcome.experienceText()).toBe('+180');
      expect(outcome.coinsText()).toBe('+45');

      const breakdownChild = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
        .componentInstance as ResultBreakdownComponent;
      expect(breakdownChild.breakdown().rows[0]?.score).toBe(90);
      expect(breakdownChild.breakdown().rows[0]?.contribution).toBe(90);

      // Refreshes history/progress and stops polling
      http.match(req => req.url !== REVIEW('a1')).forEach(req => req.cancelled || req.flush({}));
      vi.advanceTimersByTime(6000);
      await tick();
      http.expectNone(REVIEW('a1'));
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('polls initial PENDING on page load and does not increment rectificationReset when it applies', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await openTeacherReview({
        result_revision: 1,
        rectification: {
          result_revision: 1,
          source_revision: 1,
          status: 'PENDING',
          source_quality: null,
          rectified_at: null,
          criteria: [],
        },
      });
      const page = fixture.componentInstance;

      expect(page.rectificationPendingNotice()).toBe(true);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="rectification-pending"]',
        ),
      ).not.toBeNull();

      vi.advanceTimersByTime(3000);
      await tick();
      http.expectOne(REVIEW('a1')).flush(
        review({
          result_revision: 2,
          score: 88,
          rectification: {
            result_revision: 2,
            source_revision: 2,
            status: 'APPLIED',
            source_quality: 88,
            rectified_at: '2026-10-10T12:00:00Z',
            criteria: [],
          },
        }),
      );
      await tick();

      expect(page.rectificationPendingNotice()).toBe(false);
      expect(page.rectificationReset()).toBe(0);
      http.match(req => req.url !== REVIEW('a1')).forEach(req => req.cancelled || req.flush({}));
      vi.advanceTimersByTime(6000);
      await tick();
      http.expectNone(REVIEW('a1'));
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('shows danger callout on CONFLICT and stops polling without resetting locals', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await openTeacherReview();
      const page = fixture.componentInstance;

      page.rectifyGrade({
        reason: 'Conflicto',
        expectedRevision: 1,
        criteria: [{ criterionId: 'crit-1', score: 80 }],
      });
      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush({ attempt_id: 'a1', grade_revision: 2, quality: 80 });
      await tick();

      http.expectOne(REVIEW('a1')).flush(
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 1,
          score: 70,
          rectification: {
            result_revision: 1,
            source_revision: 1,
            status: 'CONFLICT',
            source_quality: null,
            rectified_at: null,
            criteria: [],
          },
        }),
      );
      await tick();

      expect(page.rectificationBusy()).toBe(false);
      expect(page.rectificationReset()).toBe(0);
      expect(page.rectificationConflict()).toBe(true);
      const callout = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="rectification-conflict"]',
      );
      expect(callout).not.toBeNull();
      expect(callout?.textContent).toContain('practicalReview.rectification.conflict.body');

      vi.advanceTimersByTime(6000);
      await tick();
      http.expectNone(REVIEW('a1'));
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('handles 409 staleRevision by reloading Motor and history while preserving child instance, saved edits, and reason', async () => {
      await openTeacherReview();
      const page = fixture.componentInstance;
      const breakdownBefore = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
        .componentInstance as ResultBreakdownComponent;
      breakdownBefore.savedPreviews.set(
        new Map([
          [
            'CORRECTNESS',
            {
              scoreText: '80',
              score: 80,
              contributionText: '40',
              feedback: '',
              scoreChanged: true,
              feedbackChanged: false,
            },
          ],
        ]),
      );
      page.publishRectification({
        adjustment: {
          reason: 'Motivo preservado',
          expectedRevision: 1,
          dimensions: [{ dimension: 'CORRECTNESS', score: 80 }],
        },
        criterionFeedback: {},
      });

      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush(
          {
            type: 'https://problems.utn.tech/grade-adjustment-stale-revision',
            status: 409,
            code: 'GRADE_ADJUSTMENT_STALE_REVISION',
            params: { current_revision: 2 },
          },
          { status: 409, statusText: 'Conflict' },
        );
      await tick();

      expect(page.rectificationBusy()).toBe(false);
      expect(page.rectificationReset()).toBe(0);
      expect(page.rectificationError()?.kind).toBe('staleRevision');
      expect(page.rectificationError()?.params?.['current_revision']).toBe(2);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-testid="rectification-error"]'),
      ).not.toBeNull();

      // Re-reads Motor and history without auto-resubmitting POST
      http.expectOne(REVIEW('a1')).flush(
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 2,
          score: 78,
          rectification: {
            result_revision: 2,
            source_revision: 2,
            status: 'APPLIED',
            source_quality: 78,
            rectified_at: '2026-10-10T12:00:00Z',
          },
        }),
      );
      http.expectOne(TEACHER_HISTORY).flush([listRow('a1', 1, 78)]);
      http.expectNone(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'));
      await tick();

      const breakdownAfter = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
        .componentInstance as ResultBreakdownComponent;
      expect(breakdownAfter).toBe(breakdownBefore);
      expect(breakdownAfter.savedPreviews().get('CORRECTNESS')?.score).toBe(80);
      expect(breakdownAfter.expectedRevision()).toBe(2);
      expect(page.expectedResultRevision()).toBe(2);
      expect(page.rectificationReset()).toBe(0);
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('handles 503 criteriaDisabled by disabling criteria editing while keeping global adjustment available', async () => {
      await openTeacherReview();
      const page = fixture.componentInstance;

      page.rectifyGrade({
        reason: 'Deshabilitado',
        expectedRevision: 1,
        criteria: [{ criterionId: 'crit-1', score: 80 }],
      });

      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush(
          {
            type: 'https://problems.utn.tech/grade-adjustment-criteria-disabled',
            status: 503,
            code: 'GRADE_ADJUSTMENT_CRITERIA_DISABLED',
          },
          {
            status: 503,
            statusText: 'Service Unavailable',
          },
        );
      await tick();

      expect(page.rectificationBusy()).toBe(false);
      expect(page.criteriaEditingDisabled()).toBe(true);
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('[data-testid="rectification-criteria-disabled"]')).toBeNull();
      expect(root.querySelectorAll('.rectification-notice generic-callout')).toHaveLength(1);
      expect(root.querySelector('.rectification-notice')?.textContent).toContain(
        'practicalReview.resultBreakdown.editor.disabledNotice',
      );

      // Global adjustment remains available
      page.adjustGrade({ quality: 88, reason: 'Global' });
      const globalPost = http.expectOne(
        req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'),
      );
      expect((globalPost.request.body as Record<string, unknown>)['quality']).toBe(88);
      globalPost.flush({ attempt_id: 'a1', grade_revision: 2, quality: 88 });
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('bounds polling at 20 reads, clears busy, and lets the user retry reading without resending POST', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await openTeacherReview();
      const page = fixture.componentInstance;

      page.rectifyGrade({
        reason: 'Timeout test',
        expectedRevision: 1,
        criteria: [{ criterionId: 'crit-1', score: 80 }],
      });
      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush({ attempt_id: 'a1', grade_revision: 2, quality: 80 });
      await tick();

      const pendingReview = (): Record<string, unknown> =>
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 1,
          score: 70,
          rectification: {
            result_revision: 1,
            source_revision: 1,
            status: 'PENDING',
            source_quality: null,
            rectified_at: null,
          },
        });

      http.expectOne(REVIEW('a1')).flush(pendingReview());
      await tick();

      for (let i = 0; i < 20; i++) {
        vi.advanceTimersByTime(3000);
        await tick();
        http.expectOne(REVIEW('a1')).flush(pendingReview());
        await tick();
      }

      expect(page.rectificationPollTimedOut()).toBe(true);
      expect(page.rectificationBusy()).toBe(false);
      expect(page.rectificationEditorBusy()).toBe(true);

      // Child editor remains locked while revision 2 is pending: attempting local edits does nothing
      const breakdown = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
        .componentInstance as ResultBreakdownComponent;
      expect(breakdown.rectificationBusy()).toBe(true);
      breakdown.startEditingAll();
      expect(breakdown.isEditingSession()).toBe(false);

      // Attempting to publish again while revision 2 is still pending must NOT send a second POST
      page.rectifyGrade({
        reason: 'Segundo intento',
        expectedRevision: 1,
        criteria: [{ criterionId: 'crit-1', score: 85 }],
      });
      http.expectNone(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'));

      // No 21st poll
      vi.advanceTimersByTime(6000);
      await tick();
      http.expectNone(REVIEW('a1'));

      // Retry status reads GET /review without resending POST
      page.retryRectificationStatus();
      await tick();
      http.expectNone(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'));
      http.expectOne(REVIEW('a1')).flush(
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 2,
          score: 80,
          rectification: {
            result_revision: 2,
            source_revision: 2,
            status: 'APPLIED',
            source_quality: 80,
            rectified_at: '2026-10-10T12:00:00Z',
          },
        }),
      );
      await tick();
      expect(page.acknowledgedScores()?.seq).toBeGreaterThan(0);
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('cancels polling on destroy and resets state when navigating to another attempt', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await openTeacherReview();
      const page = fixture.componentInstance;

      page.rectifyGrade({
        reason: 'Nav test',
        expectedRevision: 1,
        criteria: [{ criterionId: 'crit-1', score: 80 }],
      });
      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush({ attempt_id: 'a1', grade_revision: 2, quality: 80 });
      await tick();
      http.expectOne(REVIEW('a1')).flush(review({ result_revision: 1, score: 70 }));
      await tick();

      // Navigate to a2
      attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
      await tick();
      expect(page.rectificationBusy()).toBe(false);

      http
        .expectOne(REVIEW('a2'))
        .flush(review({ attempt_id: 'a2', result_revision: 1, score: 65 }));
      await tick();
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));

      vi.advanceTimersByTime(6000);
      await tick();
      http.expectNone(REVIEW('a1'));
      http.expectNone(REVIEW('a2'));

      // Destroy cancels any timer too
      fixture.destroy();
      vi.advanceTimersByTime(6000);
      http.expectNone(REVIEW('a1'));
      http.expectNone(REVIEW('a2'));
    });

    it('uses effective requiredMinimumsMet so planMinimumsTarget does not treat a rectified-to-true attempt as failed minimums', async () => {
      await openTeacherReview({
        required_minimums_met: false,
        criteria: [{ criterion_id: 'crit-1', score: 80 }],
        rectification: {
          result_revision: 2,
          source_revision: 2,
          status: 'APPLIED',
          source_quality: 80,
          rectified_at: '2026-10-10T12:00:00Z',
          required_minimums_met: true,
        },
      });
      expect(fixture.componentInstance.effectiveRequiredMinimumsMet()).toBe(true);
      http.expectNone(PRACTICAL('a1', 'corrections/latest'));
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('recovers from HTTP error during polling with retry button without losing child edits or resending POST', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await openTeacherReview();
      const page = fixture.componentInstance;
      const breakdownBefore = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
        .componentInstance as ResultBreakdownComponent;

      page.rectifyGrade({
        reason: 'Motivo con error transitorio',
        expectedRevision: 1,
        criteria: [{ criterionId: 'crit-1', score: 82 }],
      });
      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush({ attempt_id: 'a1', grade_revision: 2, quality: 82 });
      await tick();

      // Poll fails with 500
      http
        .expectOne(REVIEW('a1'))
        .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
      await tick();

      expect(page.rectificationPollFailed()).toBe(true);
      expect(page.rectificationBusy()).toBe(false);
      expect(page.rectificationEditorBusy()).toBe(true);
      expect(breakdownBefore.rectificationBusy()).toBe(true);
      expect(page.view()).toBe('ready');
      const pendingCallout = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="rectification-pending"]',
      );
      expect(pendingCallout).not.toBeNull();
      expect(pendingCallout?.textContent).toContain('practicalReview.rectification.pending.failed');

      // Retry only re-reads GET /review without resending POST
      page.retryRectificationStatus();
      await tick();
      http.expectNone(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'));
      http.expectOne(REVIEW('a1')).flush(
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 2,
          score: 82,
          rectification: {
            result_revision: 2,
            source_revision: 2,
            status: 'APPLIED',
            source_quality: 82,
            rectified_at: '2026-10-10T12:00:00Z',
          },
        }),
      );
      await tick();

      expect(page.rectificationPollFailed()).toBe(false);
      expect(page.acknowledgedScores()?.seq).toBeGreaterThan(0);
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('does not let a previous CONFLICT snapshot cancel a newly submitted POST before fresh read completes', async () => {
      await openTeacherReview({
        rectification: {
          result_revision: 1,
          source_revision: 1,
          status: 'CONFLICT',
          source_quality: null,
          rectified_at: null,
          criteria: [],
        },
      });
      const page = fixture.componentInstance;

      page.rectifyGrade({
        reason: 'Reintento tras conflicto previo',
        expectedRevision: 1,
        criteria: [{ criterionId: 'crit-1', score: 85 }],
      });
      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush({ attempt_id: 'a1', grade_revision: 2, quality: 85 });
      await tick();

      // Must still be busy/pending while awaiting the fresh GET /review, not cancelled by prior CONFLICT
      expect(page.rectificationBusy()).toBe(true);
      expect(page.rectificationConflict()).toBe(false);

      http.expectOne(REVIEW('a1')).flush(
        review({
          submitted_at: '2026-10-09T11:55:00Z',
          result_revision: 2,
          score: 85,
          rectification: {
            result_revision: 2,
            source_revision: 2,
            status: 'APPLIED',
            source_quality: 85,
            rectified_at: '2026-10-10T12:00:00Z',
          },
        }),
      );
      await tick();

      expect(page.rectificationBusy()).toBe(false);
      expect(page.acknowledgedScores()?.seq).toBeGreaterThan(0);
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('does not retain previous review data when a reload answers 403 or 404, even during pending polling', async () => {
      await openTeacherReview();
      const page = fixture.componentInstance;

      // 1) Normal reload answering 404 returns to unavailable without retaining data
      page.reloadResult();
      await tick();
      http
        .expectOne(REVIEW('a1'))
        .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
      await tick();
      expect(page.current()).toBeUndefined();
      expect(page.view()).toBe('unavailable');
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));

      // 2) Reload during pending rectification answering 403 also drops retained data
      page.reloadResult();
      await tick();
      http
        .expectOne(REVIEW('a1'))
        .flush(review({ submitted_at: '2026-10-09T11:55:00Z', result_revision: 1, score: 70 }));
      await tick();
      flushBackgroundTeacherReads('a1');
      await tick();
      flushBackgroundTeacherReads('a1');
      await tick();
      expect(page.view()).toBe('ready');

      page.rectifyGrade({
        reason: 'Acceso revocado',
        expectedRevision: 1,
        criteria: [{ criterionId: 'crit-1', score: 85 }],
      });
      http
        .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
        .flush({ attempt_id: 'a1', grade_revision: 2, quality: 85 });
      await tick();

      http
        .expectOne(REVIEW('a1'))
        .flush({ message: 'forbidden' }, { status: 403, statusText: 'Forbidden' });
      await tick();

      expect(page.current()).toBeUndefined();
      expect(page.view()).toBe('unavailable');
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    it('does not silence transient 500 errors on reloads unrelated to rectification', async () => {
      await openTeacherReview();
      const page = fixture.componentInstance;

      page.reloadResult();
      await tick();
      http
        .expectOne(REVIEW('a1'))
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
      await tick();

      expect(page.current()).toBeUndefined();
      expect(page.view()).toBe('error');
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    describe('textual explanation publication alongside rectification', () => {
      const DRAFT = (id = 'a1'): string =>
        `/api/practical-challenge/assessment/attempts/${id}/code-reviews/grading-feedback/draft`;
      const PUBLISH_DRAFT = (id = 'a1'): string => `${DRAFT(id)}/publish`;

      const publishedFeedback = (): Record<string, unknown> => ({
        feedback_id: 'fb-1',
        revision: 1,
        teacher_modified: false,
        published_at: '2026-10-09T12:00:00Z',
        content: {
          summary: 'Resumen',
          language: 'es',
          criteria: [{ criterion_id: 'crit-1', feedback: 'Explicación original' }],
          comments: [],
        },
      });

      const openCriteriaWithFeedback = async (withDraft = false): Promise<void> => {
        await open(
          { challengeId: 'c1', cohortId: 'cohort-1', tab: 'review' },
          { reviewMode: 'teacher' },
        );
        http.expectOne(REVIEW('a1')).flush(
          review({
            submitted_at: '2026-10-09T11:55:00Z',
            result_revision: 1,
            score: 70,
            criteria: [
              {
                criterion_id: 'crit-1',
                label: 'Diseño',
                weight: 100,
                effective_weight: 100,
                score: 70,
                contribution: 70,
              },
            ],
          }),
        );
        await tick();
        http
          .match(req => req.url.includes('/attempts?courseId='))
          .forEach(req => req.cancelled || req.flush([listRow('a1', 1, 70)]));
        http.match(TEACHER_REVIEWS).forEach(req => {
          if (req.cancelled) return;
          req.flush({
            published: [],
            draft: null,
            grading_feedback: {
              published: publishedFeedback(),
              draft: withDraft
                ? {
                    feedback_id: 'fb-1',
                    base_revision: 1,
                    content: publishedFeedback()['content'],
                  }
                : null,
            },
          });
        });
        flushBackgroundTeacherReads('a1');
        await tick();
        flushBackgroundTeacherReads('a1');
        await tick();
      };

      it('executes grade POST first, then open draft, PATCH criterion_feedback, and publish in order', async () => {
        await openCriteriaWithFeedback(false);
        const page = fixture.componentInstance;
        expect(page.editableFeedbackIds()).toEqual(['crit-1']);

        page.publishRectification({
          adjustment: {
            reason: 'Nota + texto',
            expectedRevision: 1,
            criteria: [{ criterionId: 'crit-1', score: 85 }],
          },
          criterionFeedback: { 'crit-1': 'Explicación rectificada' },
        });

        // 1) Grade POST happens first; draft is NOT opened yet
        http.expectNone(DRAFT('a1'));
        const gradePost = http.expectOne(
          req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'),
        );
        gradePost.flush({ attempt_id: 'a1', grade_revision: 2, quality: 85 });

        // 2) Open draft -> 3) PATCH -> 4) Publish
        const openReq = http.expectOne(req => req.method === 'POST' && req.url === DRAFT('a1'));
        openReq.flush({
          feedback_id: 'fb-1',
          base_revision: 1,
          content: publishedFeedback()['content'],
        });

        const patchReq = http.expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'));
        expect(patchReq.request.body).toEqual({
          criterion_feedback: { 'crit-1': 'Explicación rectificada' },
        });
        patchReq.flush({
          feedback_id: 'fb-1',
          base_revision: 1,
          content: {
            summary: 'Resumen',
            criteria: [{ criterion_id: 'crit-1', feedback: 'Explicación rectificada' }],
            comments: [],
          },
        });

        const pubReq = http.expectOne(
          req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'),
        );
        pubReq.flush({ ...publishedFeedback(), revision: 2, teacher_modified: true });
        await tick();

        expect(page.acknowledgedFeedback()?.feedback).toEqual({
          'crit-1': 'Explicación rectificada',
        });
        expect(page.acknowledgedScores()).toBeNull();

        // Motor APPLIED increments scoreReset without touching feedbackReset again
        http.expectOne(REVIEW('a1')).flush(
          review({
            submitted_at: '2026-10-09T11:55:00Z',
            result_revision: 2,
            score: 85,
            rectification: {
              result_revision: 2,
              source_revision: 2,
              status: 'APPLIED',
              source_quality: 85,
              rectified_at: '2026-10-10T12:00:00Z',
              criteria: [],
            },
          }),
        );
        await tick();
        expect(page.acknowledgedScores()?.seq).toBeGreaterThan(0);
        expect(page.acknowledgedFeedback()?.feedback).toEqual({
          'crit-1': 'Explicación rectificada',
        });
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('publishes text-only without any grade-adjustments POST', async () => {
        await openCriteriaWithFeedback(true);
        const page = fixture.componentInstance;

        page.publishRectification({
          adjustment: null,
          criterionFeedback: { 'crit-1': 'Solo texto' },
        });

        http.expectNone(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'));
        http.expectNone(req => req.method === 'POST' && req.url === DRAFT('a1'));
        const patchReq = http.expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'));
        expect(patchReq.request.body).toEqual({
          criterion_feedback: { 'crit-1': 'Solo texto' },
        });
        patchReq.flush({
          feedback_id: 'fb-1',
          base_revision: 1,
          content: publishedFeedback()['content'],
        });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        expect(page.acknowledgedFeedback()?.feedback).toEqual({
          'crit-1': 'Solo texto',
        });
        expect(page.acknowledgedScores()).toBeNull();
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('still publishes text when grade POST fails and retries only grade without re-sending text', async () => {
        await openCriteriaWithFeedback(true);
        const page = fixture.componentInstance;

        page.publishRectification({
          adjustment: {
            reason: 'Falla nota',
            expectedRevision: 1,
            criteria: [{ criterionId: 'crit-1', score: 88 }],
          },
          criterionFeedback: { 'crit-1': 'Texto OK' },
        });

        http
          .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
          .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });

        // Text still executes and publishes
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        expect(page.acknowledgedFeedback()?.feedback).toEqual({
          'crit-1': 'Texto OK',
        });
        expect(page.gradePublishOutcome()).toBe('failed');
        expect(page.textPublishOutcome()).toBe('published');
        expect(page.rectificationOutcomeNotice()?.canRetryGrade).toBe(true);
        expect(page.rectificationOutcomeNotice()?.canRetryText).toBe(false);

        // Retry sends ONLY grade POST
        page.retryGradePublication();
        http
          .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
          .flush({ attempt_id: 'a1', grade_revision: 2, quality: 88 });
        http.expectNone(DRAFT('a1'));
        http.expectNone(PUBLISH_DRAFT('a1'));
        await tick();
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('retries only text when grade succeeds (or APPLIED) and text PATCH/publish fails, without double grade POST', async () => {
        await openCriteriaWithFeedback(true);
        const page = fixture.componentInstance;
        const breakdownChild = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
          .componentInstance as ResultBreakdownComponent;
        breakdownChild.savedPreviews.set(
          new Map([
            [
              'crit-1',
              {
                score: 90,
                scoreChanged: true,
                feedback: 'Explicación fallida',
                feedbackChanged: true,
              },
            ],
          ]),
        );

        page.publishRectification({
          adjustment: {
            reason: 'Nota OK',
            expectedRevision: 1,
            criteria: [{ criterionId: 'crit-1', score: 90 }],
          },
          criterionFeedback: { 'crit-1': 'Explicación fallida' },
        });

        http
          .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
          .flush({ attempt_id: 'a1', grade_revision: 2, quality: 90 });

        // PATCH succeeds, publish fails with 500
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
        await tick();

        // Grade reaches APPLIED before text is retried -> scoreReset clears ONLY score, preserving feedback!
        http.expectOne(REVIEW('a1')).flush(
          review({
            submitted_at: '2026-10-09T11:55:00Z',
            result_revision: 2,
            score: 90,
            rectification: {
              result_revision: 2,
              source_revision: 2,
              status: 'APPLIED',
              source_quality: 90,
              rectified_at: '2026-10-10T12:00:00Z',
              criteria: [],
            },
          }),
        );
        await tick();

        expect(page.acknowledgedScores()?.seq).toBeGreaterThan(0);
        expect(page.acknowledgedFeedback()).toBeNull();
        expect(breakdownChild.savedPreviews().get('crit-1')?.feedbackChanged).toBe(true);
        expect(breakdownChild.savedPreviews().get('crit-1')?.feedback).toBe('Explicación fallida');
        expect(page.rectificationOutcomeNotice()?.canRetryText).toBe(true);
        expect(page.rectificationOutcomeNotice()?.canRetryGrade).toBe(false);

        // Retry text: sends PATCH + publish without re-sending grade POST!
        page.retryTextPublication();
        http.expectNone(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'));
        const retryPatch = http.expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'));
        expect(retryPatch.request.body).toEqual({
          criterion_feedback: { 'crit-1': 'Explicación fallida' },
        });
        retryPatch.flush({
          feedback_id: 'fb-1',
          base_revision: 1,
          content: publishedFeedback()['content'],
        });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        expect(page.acknowledgedFeedback()?.feedback).toEqual({
          'crit-1': 'Explicación fallida',
        });
        expect(breakdownChild.savedPreviews().size).toBe(0);
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('shows bothFailed notice and preserves text on draft 409 conflict', async () => {
        await openCriteriaWithFeedback(true);
        const page = fixture.componentInstance;

        page.publishRectification({
          adjustment: {
            reason: 'Ambos fallan',
            expectedRevision: 1,
            criteria: [{ criterionId: 'crit-1', score: 80 }],
          },
          criterionFeedback: { 'crit-1': 'Texto en conflicto' },
        });

        http
          .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
          .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({ message: 'conflict' }, { status: 409, statusText: 'Conflict' });
        await tick();

        const notice = page.rectificationOutcomeNotice();
        expect(notice?.tone).toBe('danger');
        expect(notice?.canRetryGrade).toBe(true);
        expect(notice?.canRetryText).toBe(true);
        expect(page.textPublishError()?.kind).toBe('conflict');
        expect(page.pendingTextFeedback()).toEqual({ 'crit-1': 'Texto en conflicto' });
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('returns empty editableFeedbackIds for dimensions or attempts without published feedback, and sends no PATCH on dimensions confirmation', async () => {
        await openTeacherReview();
        const page = fixture.componentInstance;
        expect(page.editableFeedbackIds()).toEqual([]);

        const breakdownChild = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
          .componentInstance as ResultBreakdownComponent;
        const [dimRow] = breakdownChild.views();
        breakdownChild.startEditingAll();
        breakdownChild.changeScoreText(dimRow, '82');
        breakdownChild.saveAllPreviews();
        page.publishRectification({
          adjustment: {
            reason: 'Solo dimensión',
            expectedRevision: 1,
            dimensions: [{ dimension: 'CORRECTNESS', score: 82 }],
          },
          criterionFeedback: {},
        });

        const gradePost = http.expectOne(
          req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'),
        );
        expect(gradePost.request.body).toEqual({
          reason: 'Solo dimensión',
          expected_revision: 1,
          dimensions: [{ dimension: 'CORRECTNESS', score: 82 }],
          code_review_id: 'rev-pub-1',
        });
        gradePost.flush({ attempt_id: 'a1', grade_revision: 2, quality: 82 });
        http.expectNone(DRAFT('a1'));
        http.expectNone(PUBLISH_DRAFT('a1'));
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('does not skip PATCH when teacher edits text B after PATCH A + publish 500 (Fix 3)', async () => {
        await openCriteriaWithFeedback(true);
        const page = fixture.componentInstance;

        page.publishRectification({
          adjustment: null,
          criterionFeedback: { 'crit-1': 'Texto A' },
        });
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
        await tick();

        // Teacher edits new text B and publishes -> must PATCH B before publishing!
        page.publishRectification({
          adjustment: null,
          criterionFeedback: { 'crit-1': 'Texto B' },
        });
        const patchB = http.expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'));
        expect(patchB.request.body).toEqual({ criterion_feedback: { 'crit-1': 'Texto B' } });
        patchB.flush({
          feedback_id: 'fb-1',
          base_revision: 1,
          content: publishedFeedback()['content'],
        });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        expect(page.acknowledgedFeedback()?.feedback).toEqual({ 'crit-1': 'Texto B' });
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('preserves newer local edit when retrying prior snapshot after failure (Fix 2)', async () => {
        await openCriteriaWithFeedback(true);
        const page = fixture.componentInstance;
        const breakdownChild = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
          .componentInstance as ResultBreakdownComponent;

        breakdownChild.savedPreviews.set(
          new Map([
            [
              'crit-1',
              {
                score: 70,
                scoreChanged: false,
                feedback: 'Texto viejo',
                feedbackChanged: true,
              },
            ],
          ]),
        );

        page.publishRectification({
          adjustment: null,
          criterionFeedback: { 'crit-1': 'Texto viejo' },
        });
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
        await tick();

        // Teacher edits a newer value while retry button still holds prior snapshot
        breakdownChild.startEditingAll();
        breakdownChild.changePreview(breakdownChild.views()[0].id, {
          feedback: 'Texto NUEVO local',
        });
        breakdownChild.saveAllPreviews();
        fixture.detectChanges();

        page.retryTextPublication();
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        // Newer local edit must stay intact and unpublished!
        expect(breakdownChild.savedPreviews().get('crit-1')?.feedbackChanged).toBe(true);
        expect(breakdownChild.savedPreviews().get('crit-1')?.feedback).toBe('Texto NUEVO local');
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('updates gradePublishOutcome to conflict when Motor rejects accepted grade while text failed (Fix 6)', async () => {
        await openCriteriaWithFeedback(true);
        const page = fixture.componentInstance;

        page.publishRectification({
          adjustment: {
            reason: 'Nota conflicto',
            expectedRevision: 1,
            criteria: [{ criterionId: 'crit-1', score: 85 }],
          },
          criterionFeedback: { 'crit-1': 'Texto fallido' },
        });
        http
          .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
          .flush({ attempt_id: 'a1', grade_revision: 2, quality: 85 });
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
        await tick();

        // Motor returns CONFLICT for grade
        http.expectOne(REVIEW('a1')).flush(
          review({
            submitted_at: '2026-10-09T11:55:00Z',
            result_revision: 1,
            score: 70,
            rectification: {
              result_revision: 1,
              source_revision: 1,
              status: 'CONFLICT',
              source_quality: null,
              rectified_at: null,
              criteria: [],
            },
          }),
        );
        await tick();

        expect(page.gradePublishOutcome()).toBe('conflict');
        const notice = page.rectificationOutcomeNotice();
        expect(notice?.tone).toBe('danger');
        expect(notice?.canRetryGrade).toBe(false);
        expect(notice?.canRetryText).toBe(true);
        // No duplicate standalone conflict callout alongside partial outcome notice
        expect(
          (fixture.nativeElement as HTMLElement).querySelector(
            '[data-testid="rectification-conflict"]',
          ),
        ).toBeNull();
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('preserves pending text when Motor APPLIED arrives before text PATCH fails (Fix 8)', async () => {
        await openCriteriaWithFeedback(false);
        const page = fixture.componentInstance;
        const breakdownChild = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
          .componentInstance as ResultBreakdownComponent;
        breakdownChild.savedPreviews.set(
          new Map([
            [
              'crit-1',
              {
                score: 91,
                scoreChanged: true,
                feedback: 'Explicación luego fallida',
                feedbackChanged: true,
              },
            ],
          ]),
        );

        page.publishRectification({
          adjustment: {
            reason: 'Nota rápida',
            expectedRevision: 1,
            criteria: [{ criterionId: 'crit-1', score: 91 }],
          },
          criterionFeedback: { 'crit-1': 'Explicación luego fallida' },
        });
        http
          .expectOne(req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'))
          .flush({ attempt_id: 'a1', grade_revision: 2, quality: 91 });
        await tick();

        // Motor APPLIED arrives immediately on reload before text open+PATCH finishes
        http.expectOne(REVIEW('a1')).flush(
          review({
            submitted_at: '2026-10-09T11:55:00Z',
            result_revision: 2,
            score: 91,
            rectification: {
              result_revision: 2,
              source_revision: 2,
              status: 'APPLIED',
              source_quality: 91,
              rectified_at: '2026-10-10T12:00:00Z',
              criteria: [],
            },
          }),
        );
        // Open succeeds, PATCH fails
        http
          .expectOne(req => req.method === 'POST' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
        await tick();

        expect(page.acknowledgedScores()?.scores).toEqual({ 'crit-1': 91 });
        expect(breakdownChild.savedPreviews().get('crit-1')?.scoreChanged).toBe(false);
        expect(breakdownChild.savedPreviews().get('crit-1')?.feedbackChanged).toBe(true);
        expect(breakdownChild.savedPreviews().get('crit-1')?.feedback).toBe(
          'Explicación luego fallida',
        );
        expect(page.rectificationOutcomeNotice()?.canRetryText).toBe(true);
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('hides open-draft prompt in GradingFeedback and starts global editing session from Criterios banner without HTTP', async () => {
        await openCriteriaWithFeedback(false);
        const host = fixture.nativeElement as HTMLElement;
        const gradingEl = host.querySelector('app-grading-feedback');
        expect(gradingEl?.textContent).not.toContain('Abrir borrador');

        const banner = host.querySelector('.criteria-edit-banner');
        expect(banner).not.toBeNull();
        const editBtn = banner?.querySelector('generic-button') as HTMLElement | null;
        editBtn?.click();
        fixture.detectChanges();

        http.expectNone(req => req.url.includes('/grading-feedback/draft'));
        const breakdownChild = fixture.debugElement.query(By.directive(ResultBreakdownComponent))
          .componentInstance as ResultBreakdownComponent;
        expect(breakdownChild.isEditingSession()).toBe(true);
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('never blind-publishes draftB at same baseRevision without PATCHing criterionFeedback first', async () => {
        await openCriteriaWithFeedback(true);
        const page = fixture.componentInstance;

        // First attempt: PATCH Texto A succeeds, publish fails 500
        page.publishRectification({
          adjustment: null,
          criterionFeedback: { 'crit-1': 'Texto A' },
        });
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
        await tick();

        // codeReviews reloads with a different draftB that shares base_revision: 1
        http.match(TEACHER_REVIEWS).forEach(req => {
          if (req.cancelled) return;
          req.flush({
            published: [],
            draft: null,
            grading_feedback: {
              published: publishedFeedback(),
              draft: {
                feedback_id: 'fb-draft-b',
                base_revision: 1,
                content: {
                  summary: 'Resumen',
                  language: 'es',
                  criteria: [{ criterion_id: 'crit-1', feedback: 'Otro borrador B' }],
                  comments: [],
                },
              },
            },
          });
        });
        await tick();

        // Retrying Texto A MUST PATCH Texto A onto draftB before publishing
        page.retryTextPublication();
        const patchReq = http.expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'));
        expect(patchReq.request.body).toEqual({ criterion_feedback: { 'crit-1': 'Texto A' } });
        patchReq.flush({
          feedback_id: 'fb-draft-b',
          base_revision: 1,
          content: publishedFeedback()['content'],
        });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        expect(page.acknowledgedFeedback()?.feedback).toEqual({ 'crit-1': 'Texto A' });
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });
    });

    it('updates rectificationDraft from ResultOutcomeComponent, focuses #review-bar on barRequested, and resets draft on attempt change', async () => {
      await openTeacherReview();
      const page = fixture.componentInstance;
      const host = fixture.nativeElement as HTMLElement;
      const outcomeDe = fixture.debugElement.query(By.directive(ResultOutcomeComponent));
      const outcome = outcomeDe.componentInstance as ResultOutcomeComponent;

      expect(page.rectificationDraft()).toBeNull();
      const draft = {
        scores: {
          kind: 'dimensions' as const,
          dimensions: [{ dimension: 'CORRECTNESS', score: 90 }],
        },
        expectedRevision: 1,
        criterionFeedback: {},
        estimatedScore: 90,
        belowMinimum: false,
        editingOpen: false,
        invalid: false,
      };
      outcome.rectificationDraftChange.emit(draft);
      fixture.detectChanges();
      expect(page.rectificationDraft()).toEqual(draft);

      const reviewBar = host.querySelector<HTMLElement>('#review-bar');
      expect(reviewBar).not.toBeNull();
      const scrollSpy = vi.fn();
      const focusSpy = vi.spyOn(reviewBar!, 'focus');
      reviewBar!.scrollIntoView = scrollSpy;
      outcome.barRequested.emit();
      expect(scrollSpy).toHaveBeenCalledTimes(1);
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });

      // Changing attemptId resets rectificationDraft to null
      attemptParam.next(convertToParamMap({ attemptId: 'a2' }));
      fixture.detectChanges();
      await tick();
      expect(page.rectificationDraft()).toBeNull();
      http.match(() => true).forEach(req => req.cancelled || req.flush({}));
    });

    describe('review bar rectification wiring', () => {
      const DRAFT = (id = 'a1'): string =>
        `/api/practical-challenge/assessment/attempts/${id}/code-reviews/grading-feedback/draft`;
      const PUBLISH_DRAFT = (id = 'a1'): string => `${DRAFT(id)}/publish`;
      const PUBLISH_REVIEW = (id = 'a1'): string =>
        `/api/practical-challenge/assessment/attempts/${id}/code-reviews/draft/publish`;

      const publishedFeedback = (): Record<string, unknown> => ({
        feedback_id: 'fb-1',
        revision: 1,
        teacher_modified: false,
        published_at: '2026-10-09T12:00:00Z',
        content: {
          summary: 'Resumen',
          language: 'es',
          criteria: [{ criterion_id: 'crit-1', feedback: 'Explicación original' }],
          comments: [],
        },
      });

      const openCriteriaTeacherReview = async (options?: {
        tab?: string;
        publishedRounds?: unknown[];
        draftComments?: unknown[];
        motorPatch?: Record<string, unknown>;
      }): Promise<void> => {
        await open(
          { challengeId: 'c1', cohortId: 'cohort-1', tab: options?.tab ?? 'review' },
          { reviewMode: 'teacher' },
        );
        http.expectOne(REVIEW('a1')).flush(
          review({
            submitted_at: '2026-10-09T11:55:00Z',
            result_revision: 1,
            score: 70,
            verdict: 'PASSED',
            criteria: [
              {
                criterion_id: 'crit-1',
                label: 'Diseño',
                weight: 60,
                effective_weight: 60,
                score: 70,
                contribution: 42,
              },
              {
                criterion_id: 'crit-2',
                label: 'Pruebas',
                weight: 40,
                effective_weight: 40,
                score: 70,
                contribution: 28,
              },
            ],
            ...(options?.motorPatch ?? {}),
          }),
        );
        await tick();
        http
          .match(req => req.url.includes('/attempts?courseId='))
          .forEach(req => req.cancelled || req.flush([listRow('a1', 1, 70)]));
        http.match(TEACHER_REVIEWS).forEach(req => {
          if (req.cancelled) return;
          req.flush({
            published: options?.publishedRounds ?? [],
            draft: options?.draftComments ? { comments: options.draftComments } : null,
            grading_feedback: {
              published: publishedFeedback(),
              draft: null,
            },
          });
        });
        flushBackgroundTeacherReads('a1');
        await tick();
        flushBackgroundTeacherReads('a1');
        await tick();
      };

      it('publishes code-review first, then grade-adjustments with new codeReviewId (no quality), then feedback text in order', async () => {
        await openCriteriaTeacherReview({
          draftComments: [
            {
              comment_id: 'c1',
              path: 'src/app.ts',
              start_line: 1,
              end_line: 1,
              body: 'Revisar nombre',
              suggestion: null,
            },
          ],
        });
        const page = fixture.componentInstance;
        const outcome = fixture.debugElement.query(By.directive(ResultOutcomeComponent))
          .componentInstance as ResultOutcomeComponent;

        outcome.rectificationDraftChange.emit({
          scores: {
            kind: 'criteria',
            criteria: [{ criterionId: 'crit-1', score: 85 }],
          },
          expectedRevision: 1,
          criterionFeedback: { 'crit-1': 'Mejorado' },
          estimatedScore: 79,
          belowMinimum: false,
          editingOpen: false,
          invalid: false,
        });
        fixture.detectChanges();

        page.publishReview({
          summary: 'Buen avance',
          adjustment: null,
          rectification: { reason: 'Criterio revisado', minimumsWaived: false },
        });

        // 1) POST code-review publish happens FIRST; neither grade-adjustments nor feedback draft is sent yet
        http.expectNone(ADJUSTMENTS('a1'));
        http.expectNone(DRAFT('a1'));
        const publishReq = http.expectOne(
          req => req.method === 'POST' && req.url === PUBLISH_REVIEW('a1'),
        );
        expect(publishReq.request.body).toEqual({ summary: 'Buen avance' });
        publishReq.flush({
          review_id: 'rev-new-1',
          submission_sha: 'b'.repeat(40),
          reviewer_id: 't1',
          state: 'PUBLISHED',
          summary: 'Buen avance',
          created_at: '2026-10-09T12:00:00Z',
          updated_at: '2026-10-09T12:00:00Z',
          published_at: '2026-10-09T12:00:00Z',
          comments: [],
        });

        // 2) POST grade-adjustments happens NEXT with the newly published codeReviewId (no quality, no minimumsWaived)
        http.expectNone(DRAFT('a1'));
        const gradeReq = http.expectOne(
          req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'),
        );
        expect(gradeReq.request.body).toEqual({
          reason: 'Criterio revisado',
          expected_revision: 1,
          criteria: [{ criterion_id: 'crit-1', score: 85 }],
          code_review_id: 'rev-new-1',
        });
        expect('quality' in (gradeReq.request.body as Record<string, unknown>)).toBe(false);
        expect('minimums_waived' in (gradeReq.request.body as Record<string, unknown>)).toBe(false);
        gradeReq.flush({ adjustment_id: 'j1', grade_revision: 2, quality: 79 });

        // 3) Feedback draft open -> PATCH -> publish happens AFTER grade-adjustments
        const openReq = http.expectOne(req => req.method === 'POST' && req.url === DRAFT('a1'));
        openReq.flush({
          feedback_id: 'fb-1',
          base_revision: 1,
          content: publishedFeedback()['content'],
        });
        const patchReq = http.expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'));
        expect(patchReq.request.body).toEqual({ criterion_feedback: { 'crit-1': 'Mejorado' } });
        patchReq.flush({
          feedback_id: 'fb-1',
          base_revision: 1,
          content: publishedFeedback()['content'],
        });
        const pubFbReq = http.expectOne(
          req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'),
        );
        pubFbReq.flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        expect(page.acknowledgedFeedback()?.feedback).toEqual({ 'crit-1': 'Mejorado' });
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('publishes rectification alone without code-review POST using lastPublished codeReviewId or null', async () => {
        await openCriteriaTeacherReview({
          publishedRounds: [
            {
              review_id: 'rev-last',
              submission_sha: 'b'.repeat(40),
              reviewer_id: 't1',
              state: 'PUBLISHED',
              summary: 'Prev',
              created_at: '2026-10-09T12:00:00Z',
              updated_at: '2026-10-09T12:00:00Z',
              published_at: '2026-10-09T12:00:00Z',
              comments: [],
            },
          ],
        });
        const page = fixture.componentInstance;
        const outcome = fixture.debugElement.query(By.directive(ResultOutcomeComponent))
          .componentInstance as ResultOutcomeComponent;

        outcome.rectificationDraftChange.emit({
          scores: {
            kind: 'criteria',
            criteria: [{ criterionId: 'crit-1', score: 80 }],
          },
          expectedRevision: 1,
          criterionFeedback: { 'crit-1': 'Solo rectificación' },
          estimatedScore: 76,
          belowMinimum: false,
          editingOpen: false,
          invalid: false,
        });
        fixture.detectChanges();

        page.publishReview({
          summary: null,
          adjustment: null,
          rectification: { reason: 'Sin comentarios', minimumsWaived: false },
        });

        http.expectNone(PUBLISH_REVIEW('a1'));
        const gradeReq = http.expectOne(
          req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'),
        );
        expect(gradeReq.request.body).toEqual({
          reason: 'Sin comentarios',
          expected_revision: 1,
          criteria: [{ criterion_id: 'crit-1', score: 80 }],
          code_review_id: 'rev-last',
        });
        gradeReq.flush({ adjustment_id: 'j1', grade_revision: 2, quality: 76 });

        http
          .expectOne(req => req.method === 'POST' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        http
          .expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('publishes text-only rectification without grade-adjustments or code-review POST', async () => {
        await openCriteriaTeacherReview();
        const page = fixture.componentInstance;
        const outcome = fixture.debugElement.query(By.directive(ResultOutcomeComponent))
          .componentInstance as ResultOutcomeComponent;

        outcome.rectificationDraftChange.emit({
          scores: null,
          expectedRevision: 1,
          criterionFeedback: { 'crit-1': 'Solo explicación' },
          estimatedScore: null,
          belowMinimum: false,
          editingOpen: false,
          invalid: false,
        });
        fixture.detectChanges();

        page.publishReview({
          summary: null,
          adjustment: null,
          rectification: { reason: '', minimumsWaived: false },
        });

        http.expectNone(PUBLISH_REVIEW('a1'));
        http.expectNone(ADJUSTMENTS('a1'));
        http
          .expectOne(req => req.method === 'POST' && req.url === DRAFT('a1'))
          .flush({
            feedback_id: 'fb-1',
            base_revision: 1,
            content: publishedFeedback()['content'],
          });
        const patchReq = http.expectOne(req => req.method === 'PATCH' && req.url === DRAFT('a1'));
        expect(patchReq.request.body).toEqual({
          criterion_feedback: { 'crit-1': 'Solo explicación' },
        });
        patchReq.flush({
          feedback_id: 'fb-1',
          base_revision: 1,
          content: publishedFeedback()['content'],
        });
        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_DRAFT('a1'))
          .flush({ ...publishedFeedback(), revision: 2 });
        await tick();

        expect(page.acknowledgedFeedback()?.feedback).toEqual({ 'crit-1': 'Solo explicación' });
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('sends dimensions (not criteria) and minimums_waived only when waived', async () => {
        await openCriteriaTeacherReview();
        const page = fixture.componentInstance;
        const outcome = fixture.debugElement.query(By.directive(ResultOutcomeComponent))
          .componentInstance as ResultOutcomeComponent;

        outcome.rectificationDraftChange.emit({
          scores: {
            kind: 'dimensions',
            dimensions: [{ dimension: 'CORRECTNESS', score: 92 }],
          },
          expectedRevision: 1,
          criterionFeedback: {},
          estimatedScore: 92,
          belowMinimum: true,
          editingOpen: false,
          invalid: false,
        });
        fixture.detectChanges();

        page.publishReview({
          summary: null,
          adjustment: null,
          rectification: { reason: 'Dispensado', minimumsWaived: true },
        });

        const gradeReq = http.expectOne(
          req => req.method === 'POST' && req.url === ADJUSTMENTS('a1'),
        );
        expect(gradeReq.request.body).toEqual({
          reason: 'Dispensado',
          expected_revision: 1,
          minimums_waived: true,
          dimensions: [{ dimension: 'CORRECTNESS', score: 92 }],
          code_review_id: null,
        });
        expect('criteria' in (gradeReq.request.body as Record<string, unknown>)).toBe(false);
        gradeReq.flush({ adjustment_id: 'j1', grade_revision: 2, quality: 92 });
        await tick();

        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('stops before grade-adjustments and text when code-review POST fails, keeping draft and bar error', async () => {
        await openCriteriaTeacherReview({
          draftComments: [
            {
              comment_id: 'c1',
              path: 'src/app.ts',
              start_line: 1,
              end_line: 1,
              body: 'Comentario',
              suggestion: null,
            },
          ],
        });
        const page = fixture.componentInstance;
        const outcome = fixture.debugElement.query(By.directive(ResultOutcomeComponent))
          .componentInstance as ResultOutcomeComponent;
        const reviewBar = fixture.debugElement.query(By.directive(ReviewBarComponent))
          .componentInstance as ReviewBarComponent;

        const draft = {
          scores: {
            kind: 'criteria' as const,
            criteria: [{ criterionId: 'crit-1', score: 85 }],
          },
          expectedRevision: 1,
          criterionFeedback: { 'crit-1': 'Pendiente' },
          estimatedScore: 79,
          belowMinimum: false,
          editingOpen: false,
          invalid: false,
        };
        outcome.rectificationDraftChange.emit(draft);
        fixture.detectChanges();

        page.publishReview({
          summary: 'Resumen',
          adjustment: null,
          rectification: { reason: 'Motivo', minimumsWaived: false },
        });

        http
          .expectOne(req => req.method === 'POST' && req.url === PUBLISH_REVIEW('a1'))
          .flush({ message: 'conflict' }, { status: 409, statusText: 'Conflict' });
        await tick();

        http.expectNone(ADJUSTMENTS('a1'));
        http.expectNone(DRAFT('a1'));
        http.expectNone(PUBLISH_DRAFT('a1'));
        expect(page.reviewError()?.action).toBe('publish');
        expect(reviewBar.barNotice()).not.toBeNull();
        expect(page.rectificationDraft()).toEqual(draft);
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('requestRubricEdit switches to review tab and starts editing with a single open row after panel is visible', async () => {
        await openCriteriaTeacherReview({ tab: 'summary' });
        const page = fixture.componentInstance;
        const host = fixture.nativeElement as HTMLElement;
        const panelReview = host.querySelector<HTMLElement>('#student-review-panel-review')!;
        expect(page.activeTab()).toBe('summary');
        expect(panelReview.hidden).toBe(true);

        const visibilityAtScroll: boolean[] = [];
        const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
        HTMLElement.prototype.scrollIntoView = function (this: HTMLElement): void {
          visibilityAtScroll.push(panelReview.hasAttribute('hidden'));
        };
        try {
          page.requestRubricEdit();
          fixture.detectChanges();
          await tick();
          fixture.detectChanges();

          expect(page.activeTab()).toBe('review');
          expect(panelReview.hidden).toBe(false);
          expect(visibilityAtScroll.length).toBeGreaterThan(0);
          expect(visibilityAtScroll.every(hidden => hidden === false)).toBe(true);
          expect(host.querySelector('.editing-banner')).not.toBeNull();
          expect(
            host.querySelectorAll('app-result-breakdown .row-toggle[aria-expanded="true"]').length,
          ).toBe(1);
        } finally {
          HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
          http.match(() => true).forEach(req => req.cancelled || req.flush({}));
        }
      });

      it('discardRectification clears saved rubric edits in the editor and resets rectificationDraft', async () => {
        await openCriteriaTeacherReview();
        const page = fixture.componentInstance;
        const outcome = fixture.debugElement.query(By.directive(ResultOutcomeComponent))
          .componentInstance as ResultOutcomeComponent;

        outcome.onStartGlobalEdit();
        fixture.detectChanges();
        expect(page.rectificationDraft()?.editingOpen).toBe(true);

        page.discardRectification();
        fixture.detectChanges();
        await tick();

        expect(page.rectificationReset()).toBe(1);
        expect(page.rectificationDraft()).toBeNull();
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('clicking adjust in ReviewBar enters rubric editing without opening total form when rubric is editable', async () => {
        await openCriteriaTeacherReview({ tab: 'summary', publishedRounds: [] });
        const page = fixture.componentInstance;
        const host = fixture.nativeElement as HTMLElement;
        const reviewBar = fixture.debugElement.query(By.directive(ReviewBarComponent))
          .componentInstance as ReviewBarComponent;

        expect(page.rubricEditable()).toBe(true);
        reviewBar.openAdjust();
        fixture.detectChanges();
        await tick();
        fixture.detectChanges();

        expect(reviewBar.adjustOpen()).toBe(false);
        expect(page.activeTab()).toBe('review');
        expect(host.querySelector('.editing-banner')).not.toBeNull();
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('clicking adjust in ReviewBar opens total grade form when attempt has no criteria', async () => {
        await open(
          { challengeId: 'c1', cohortId: 'cohort-1', tab: 'review' },
          { reviewMode: 'teacher' },
        );
        http.expectOne(REVIEW('a1')).flush(
          review(
            {
              submitted_at: '2026-10-09T11:55:00Z',
              result_revision: 1,
              score: 70,
              verdict: 'PASSED',
              criteria: [],
              dimensions: [],
            },
            { correction: null },
          ),
        );
        await tick();
        http
          .match(req => req.url.includes('/attempts?courseId='))
          .forEach(req => req.cancelled || req.flush([listRow('a1', 1, 70)]));
        http.match(TEACHER_REVIEWS).forEach(req => {
          if (req.cancelled) return;
          req.flush({
            published: [
              {
                review_id: 'rev-pub-1',
                submission_sha: 'b'.repeat(40),
                reviewer_id: 't1',
                state: 'PUBLISHED',
                summary: 'ok',
                created_at: '2026-10-09T12:00:00Z',
                updated_at: '2026-10-09T12:00:00Z',
                published_at: '2026-10-09T12:00:00Z',
                comments: [],
              },
            ],
            draft: null,
          });
        });
        flushBackgroundTeacherReads('a1');
        await tick();
        flushBackgroundTeacherReads('a1');
        await tick();

        const reviewBar = fixture.debugElement.query(By.directive(ReviewBarComponent))
          .componentInstance as ReviewBarComponent;
        expect(fixture.componentInstance.rubricEditable()).toBe(false);
        reviewBar.openAdjust();
        fixture.detectChanges();
        expect(reviewBar.adjustOpen()).toBe(true);
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });

      it('shows rectification pending status in ReviewBar while Motor rectification is PENDING', async () => {
        await openCriteriaTeacherReview({
          motorPatch: {
            rectification: {
              status: 'PENDING',
              source_revision: 1,
              result_revision: 1,
            },
          },
        });
        const host = fixture.nativeElement as HTMLElement;
        const reviewBar = fixture.debugElement.query(By.directive(ReviewBarComponent))
          .componentInstance as ReviewBarComponent;

        expect(reviewBar.rectificationPending()).toBe(true);
        expect(host.querySelector('app-review-bar .rectification-pending')).not.toBeNull();
        http.match(() => true).forEach(req => req.cancelled || req.flush({}));
      });
    });
  });
});
