// @vitest-environment jsdom
import '@angular/compiler';
import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import {
  CohortDashboardService,
  cohortAiSummaryEndpoint,
  cohortProgressEndpoint,
  cohortRiskEndpoint,
  cohortSummaryEndpoint,
  cohortSurveyKpiEndpoint,
  cohortXpTimelineEndpoint,
} from './cohort-dashboard.service';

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

const WIRE_RISK = {
  course_id: 'cohort-1',
  course_approval_rate: 85.0,
  risk_distribution: {
    GREEN: 30,
    YELLOW: 7,
    RED: 3,
  },
};

const WIRE_AI_SUMMARY = {
  course_cohort_id: 'cohort-1',
  total_calls: 150,
  total_prompt_tokens: 35000,
  total_completion_tokens: 15000,
  total_tokens: 50000,
  estimated_cost_usd: 1.25,
  providers: [
    {
      provider: 'OPENAI',
      calls: 100,
      prompt_tokens: 25000,
      completion_tokens: 10000,
      total_tokens: 35000,
      estimated_cost_usd: 0.9,
    },
    {
      provider: 'ANTHROPIC',
      calls: 50,
      prompt_tokens: 10000,
      completion_tokens: 5000,
      total_tokens: 15000,
      estimated_cost_usd: 0.35,
    },
  ],
};

const WIRE_SURVEY_KPI = {
  course_id: 'cohort-1',
  responses: 28,
  abstentions: 12,
  satisfied_pct: 92.5,
  detractor_pct: 5.0,
  insufficient_sample: false,
  available_after_course_close: false,
  distribution: {
    1: 1,
    2: 1,
    3: 2,
    4: 10,
    5: 14,
  },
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

/** The answer of Roadmap as it travels: snake_case, inside the platform envelope. */
const roadmapEnvelope = (data: unknown): Record<string, unknown> => ({
  data,
  success: true,
  timestamp: '2026-10-25T18:00:00Z',
});

const WIRE_PROGRESS = {
  course_id: 'cohort-1',
  roadmap_id: 'roadmap-1',
  generated_at: '2026-10-25T18:00:00Z',
  status: 'AVAILABLE',
  total_enrolled: 38,
  active_last_7_days: 29,
  xp: { total: 31160, average: 820.5, median: 790, p10: 200, p90: 1500 },
  nodes: {
    completed_pct_average: 46.3,
    by_status: { completed: 120, enabled: null, blocked: null },
  },
  streak: { average_current: 2.1, max: 14 },
  students_without_lives: 1,
  blocked_reasons: null,
  by_node: [{ node_id: 'node-1', completed: 30, blocked: null }],
};

const WIRE_TIMELINE = {
  course_id: 'cohort-1',
  generated_at: '2026-10-25T18:00:00Z',
  granularity: 'week',
  from: '2026-08-03',
  to: '2026-10-25',
  status: 'AVAILABLE',
  points: [
    { period: '2026-W42', xp_total: 900, active_students: 25 },
    { period: '2026-W43', xp_total: 1200, active_students: 29 },
  ],
};

describe('Roadmap endpoints of the cohort summary', () => {
  it('cohortProgressEndpoint_cohortId_usesTheCohortAsTheCourseOfRoadmap', () => {
    // GIVEN / WHEN / THEN
    expect(cohortProgressEndpoint('c-1')).toBe('/roadmap/courses/c-1/progress/summary');
  });

  it('cohortXpTimelineEndpoint_cohortId_isEncoded', () => {
    // GIVEN / WHEN / THEN
    expect(cohortXpTimelineEndpoint('c/1')).toBe('/roadmap/courses/c%2F1/xp-timeline');
  });
});

describe('CohortDashboardService (Roadmap)', () => {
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

  it('progressResource_noCohortYet_sendsNoRequest', () => {
    // GIVEN
    const cohortId = signal<string | undefined>(undefined);

    // WHEN
    TestBed.runInInjectionContext(() => service.progressResource(cohortId));
    TestBed.tick();

    // THEN
    http.expectNone(() => true);
  });

  it('progressResource_cohortKnown_readsTheProgressWithoutTheGlobalToast', () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    TestBed.runInInjectionContext(() => service.progressResource(cohortId));

    // WHEN
    TestBed.tick();

    // THEN
    const request = http.expectOne('/api/roadmap/courses/cohort-1/progress/summary');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(roadmapEnvelope(WIRE_PROGRESS));
  });

  it('progressResource_envelopedWireBody_isUnwrappedAndReadAsCamelCase', async () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    const progress = TestBed.runInInjectionContext(() => service.progressResource(cohortId));
    TestBed.tick();

    // WHEN
    http
      .expectOne('/api/roadmap/courses/cohort-1/progress/summary')
      .flush(roadmapEnvelope(WIRE_PROGRESS));
    await settle();

    // THEN
    const value = progress.value();
    expect(value?.courseId).toBe('cohort-1');
    expect(value?.status).toBe('AVAILABLE');
    expect(value?.totalEnrolled).toBe(38);
    expect(value?.xp?.average).toBe(820.5);
    expect(value?.nodes?.completedPctAverage).toBe(46.3);
  });

  it('progressResource_snakeCaseActiveLast7Days_isSettledIntoActiveLast7Days', async () => {
    // GIVEN: the case interceptor only turns an underscore followed by a letter into a capital,
    // so `active_last_7_days` reaches the service as `activeLast_7Days`
    const cohortId = signal<string | undefined>('cohort-1');
    const progress = TestBed.runInInjectionContext(() => service.progressResource(cohortId));
    TestBed.tick();

    // WHEN
    http
      .expectOne('/api/roadmap/courses/cohort-1/progress/summary')
      .flush(roadmapEnvelope(WIRE_PROGRESS));
    await settle();

    // THEN
    expect(progress.value()?.activeLast7Days).toBe(29);
    expect(
      (progress.value() as unknown as Record<string, unknown>)['activeLast_7Days'],
    ).toBeUndefined();
  });

  it('progressResource_keyAlreadyInCamelCase_givesTheSameActiveLast7Days', async () => {
    // GIVEN: a body that already comes as `activeLast7Days`, as it would if the converter (or a
    // camelCase mock) handled digits: the card must not go empty because of the spelling
    const cohortId = signal<string | undefined>('cohort-1');
    const progress = TestBed.runInInjectionContext(() => service.progressResource(cohortId));
    TestBed.tick();
    const { active_last_7_days: _removed, ...withoutKey } = WIRE_PROGRESS;

    // WHEN
    http
      .expectOne('/api/roadmap/courses/cohort-1/progress/summary')
      .flush(roadmapEnvelope({ ...withoutKey, activeLast7Days: 29 }));
    await settle();

    // THEN
    expect(progress.value()?.activeLast7Days).toBe(29);
  });

  it('progressResource_keyMissing_isNullNeverZero', async () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    const progress = TestBed.runInInjectionContext(() => service.progressResource(cohortId));
    TestBed.tick();
    const { active_last_7_days: _removed, ...withoutKey } = WIRE_PROGRESS;

    // WHEN
    http
      .expectOne('/api/roadmap/courses/cohort-1/progress/summary')
      .flush(roadmapEnvelope(withoutKey));
    await settle();

    // THEN
    expect(progress.value()?.activeLast7Days).toBeNull();
  });

  it('progressResource_hiddenStatistics_keepTheNullsAsNulls', async () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    const progress = TestBed.runInInjectionContext(() => service.progressResource(cohortId));
    TestBed.tick();

    // WHEN
    http.expectOne('/api/roadmap/courses/cohort-1/progress/summary').flush(
      roadmapEnvelope({
        ...WIRE_PROGRESS,
        status: 'INSUFFICIENT_SAMPLE',
        active_last_7_days: null,
        xp: null,
        nodes: {
          completed_pct_average: null,
          by_status: { completed: 7, enabled: null, blocked: null },
        },
      }),
    );
    await settle();

    // THEN
    expect(progress.value()?.status).toBe('INSUFFICIENT_SAMPLE');
    expect(progress.value()?.activeLast7Days).toBeNull();
    expect(progress.value()?.xp).toBeNull();
    expect(progress.value()?.nodes?.completedPctAverage).toBeNull();
  });

  it('xpTimelineResource_noCohortYet_sendsNoRequest', () => {
    // GIVEN
    const cohortId = signal<string | undefined>(undefined);

    // WHEN
    TestBed.runInInjectionContext(() =>
      service.xpTimelineResource(cohortId, () => ({ from: '2026-08-03', to: '2026-10-25' })),
    );
    TestBed.tick();

    // THEN
    http.expectNone(() => true);
  });

  it('xpTimelineResource_cohortKnown_asksTheWeeklyRangeInFull', () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    TestBed.runInInjectionContext(() =>
      service.xpTimelineResource(cohortId, () => ({ from: '2026-08-03', to: '2026-10-25' })),
    );

    // WHEN
    TestBed.tick();

    // THEN: from, to and the granularity are sent, never left to Roadmap's own default
    const request = http.expectOne(req => req.url === '/api/roadmap/courses/cohort-1/xp-timeline');
    expect(request.request.params.get('granularity')).toBe('week');
    expect(request.request.params.get('from')).toBe('2026-08-03');
    expect(request.request.params.get('to')).toBe('2026-10-25');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(roadmapEnvelope(WIRE_TIMELINE));
  });

  it('xpTimelineResource_envelopedWireBody_isReadAsCamelCase', async () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    const timeline = TestBed.runInInjectionContext(() =>
      service.xpTimelineResource(cohortId, () => ({ from: '2026-08-03', to: '2026-10-25' })),
    );
    TestBed.tick();

    // WHEN
    http
      .expectOne(req => req.url === '/api/roadmap/courses/cohort-1/xp-timeline')
      .flush(roadmapEnvelope(WIRE_TIMELINE));
    await settle();

    // THEN
    const value = timeline.value();
    expect(value?.courseId).toBe('cohort-1');
    expect(value?.points[1]).toEqual({ period: '2026-W43', xpTotal: 1200, activeStudents: 29 });
  });

  it('xpTimelineResource_forbiddenForAProfessorWhoDoesNotOwnTheCohort_reportsThe403', async () => {
    // GIVEN
    const cohortId = signal<string | undefined>('cohort-1');
    const timeline = TestBed.runInInjectionContext(() =>
      service.xpTimelineResource(cohortId, () => ({ from: '2026-08-03', to: '2026-10-25' })),
    );
    TestBed.tick();

    // WHEN
    http
      .expectOne(req => req.url === '/api/roadmap/courses/cohort-1/xp-timeline')
      .flush({ title: 'course.not-owner' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    // THEN
    expect((timeline.error() as HttpErrorResponse).status).toBe(403);
  });
});

describe('Backoffice and LLM endpoints of the cohort summary', () => {
  it('cohortRiskEndpoint_cohortId_pointsAtBackofficeTeacherPanel', () => {
    expect(cohortRiskEndpoint('c-1')).toBe('/backoffice/reports/courses/c-1/teacher');
    expect(cohortRiskEndpoint('c/1')).toBe('/backoffice/reports/courses/c%2F1/teacher');
  });

  it('cohortAiSummaryEndpoint_cohortId_pointsAtLlmAiConsumption', () => {
    expect(cohortAiSummaryEndpoint('c-1')).toBe('/llm/courses/c-1/ai-consumption');
    expect(cohortAiSummaryEndpoint('c/1')).toBe('/llm/courses/c%2F1/ai-consumption');
  });

  it('cohortSurveyKpiEndpoint_cohortId_pointsAtBackofficeKpis', () => {
    expect(cohortSurveyKpiEndpoint('c-1')).toBe('/backoffice/reports/courses/c-1/kpis');
    expect(cohortSurveyKpiEndpoint('c/1')).toBe('/backoffice/reports/courses/c%2F1/kpis');
  });
});

describe('CohortDashboardService (Risk, AI, Survey)', () => {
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

  it('riskResource_noCohortYet_sendsNoRequest', () => {
    const cohortId = signal<string | undefined>(undefined);
    TestBed.runInInjectionContext(() => service.riskResource(cohortId));
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('riskResource_cohortKnown_readsTheRiskDataWithoutToast', async () => {
    const cohortId = signal<string | undefined>('cohort-1');
    const risk = TestBed.runInInjectionContext(() => service.riskResource(cohortId));
    TestBed.tick();

    const req = http.expectOne('/api/backoffice/reports/courses/cohort-1/teacher');
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush(WIRE_RISK);
    await settle();

    const val = risk.value();
    expect(val?.courseId).toBe('cohort-1');
    expect(val?.courseApprovalRate).toBe(85.0);
    expect(val?.riskDistribution?.['GREEN']).toBe(30);
    expect(val?.riskDistribution?.['RED']).toBe(3);
  });

  it('aiSummaryResource_noCohortYet_sendsNoRequest', () => {
    const cohortId = signal<string | undefined>(undefined);
    TestBed.runInInjectionContext(() => service.aiSummaryResource(cohortId));
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('aiSummaryResource_cohortKnown_readsTheAiSummaryDataWithoutToast', async () => {
    const cohortId = signal<string | undefined>('cohort-1');
    const ai = TestBed.runInInjectionContext(() => service.aiSummaryResource(cohortId));
    TestBed.tick();

    const req = http.expectOne('/api/llm/courses/cohort-1/ai-consumption');
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush(WIRE_AI_SUMMARY);
    await settle();

    const val = ai.value();
    expect(val?.courseCohortId).toBe('cohort-1');
    expect(val?.totalCalls).toBe(150);
    expect(val?.estimatedCostUsd).toBe(1.25);
    expect(val?.providers.length).toBe(2);
  });

  it('surveyKpiResource_noCohortYet_sendsNoRequest', () => {
    const cohortId = signal<string | undefined>(undefined);
    TestBed.runInInjectionContext(() => service.surveyKpiResource(cohortId));
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('surveyKpiResource_cohortKnown_readsTheSurveyKpisWithoutToast', async () => {
    const cohortId = signal<string | undefined>('cohort-1');
    const survey = TestBed.runInInjectionContext(() => service.surveyKpiResource(cohortId));
    TestBed.tick();

    const req = http.expectOne('/api/backoffice/reports/courses/cohort-1/kpis');
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush(WIRE_SURVEY_KPI);
    await settle();

    const val = survey.value();
    expect(val?.courseId).toBe('cohort-1');
    expect(val?.responses).toBe(28);
    expect(val?.satisfiedPct).toBe(92.5);
    expect(val?.distribution[5]).toBe(14);
  });
});
