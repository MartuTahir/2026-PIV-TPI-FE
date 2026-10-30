import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { dayInStudentZone, lastIsoWeeksRange } from '../../data-access/cohort-xp-weeks';
import { CohortDashboardPageComponent } from './cohort-dashboard-page.component';

const summaryUrl = (cohortId: string): string => `/api/course/course-cohorts/${cohortId}/summary`;
const progressUrl = (cohortId: string): string =>
  `/api/roadmap/courses/${cohortId}/progress/summary`;
const timelineUrl = (cohortId: string): string => `/api/roadmap/courses/${cohortId}/xp-timeline`;
const communityUrl = (cohortId: string): string => `/api/community/cohorts/${cohortId}/stats`;

const wireSummary = (cohortId: string, validated = 38): Record<string, unknown> => ({
  cohort_id: cohortId,
  cohort_status: 'ACTIVE',
  status: 'OK',
  enrollments: {
    total: 42,
    by_status: { PENDING: 1, VALIDATED: validated, REJECTED: 3 },
    withdrawn: 3,
  },
  invitations: {
    total: 45,
    counts: {},
    expired_count: 1,
    registration_alert_days: 7,
    unfinished_after_alert_days: 1,
  },
  groups: 3,
  professors: 2,
  attendance: { status: 'OK', classes_given: 12, average_percent: 81.5, flagged_students: 4 },
  last_connection_buckets: null,
  generated_at: '2026-10-22T23:00:00Z',
});

const envelope = (data: unknown): Record<string, unknown> => ({
  data,
  success: true,
  timestamp: '2026-10-25T18:00:00Z',
});

const wireProgress = (cohortId: string, average = 820.5): Record<string, unknown> =>
  envelope({
    course_id: cohortId,
    roadmap_id: 'roadmap-1',
    generated_at: '2026-10-25T18:00:00Z',
    status: 'AVAILABLE',
    total_enrolled: 38,
    active_last_7_days: 29,
    xp: { total: 31160, average, median: 790, p10: 200, p90: 1500 },
    nodes: {
      completed_pct_average: 46.3,
      by_status: { completed: 120, enabled: null, blocked: null },
    },
  });

const wireTimeline = (cohortId: string): Record<string, unknown> =>
  envelope({
    course_id: cohortId,
    generated_at: '2026-10-25T18:00:00Z',
    granularity: 'week',
    from: '2026-08-03',
    to: '2026-10-25',
    status: 'AVAILABLE',
    points: [
      { period: '2026-W42', xp_total: 900, active_students: 25 },
      { period: '2026-W43', xp_total: 1200, active_students: 29 },
    ],
  });

const wireCommunity = (cohortId: string, posts = 64, unanswered = 5): Record<string, unknown> => ({
  cohort_id: cohortId,
  status: 'OK',
  generated_at: '2026-10-26T12:00:00Z',
  posts,
  questions_unanswered: unanswered,
  answers_validated_by_teacher: 12,
  open_reports: 1,
  active_participants_7d: 17,
  median_first_response_seconds: 5400,
});

describe('CohortDashboardPageComponent', () => {
  let fixture: ComponentFixture<CohortDashboardPageComponent>;
  let http: HttpTestingController;
  let routeCohort: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let loadedCohort: WritableSignal<{ id: string } | null>;
  let canView: WritableSignal<boolean>;

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => el().textContent ?? '';
  const communityText = (): string =>
    el().querySelector('app-cohort-community-summary')?.textContent ?? '';

  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
    fixture.detectChanges();
  }

  /** Opens the weekly XP section from its title button: the chart is drawn once it is open. */
  async function openXp(): Promise<void> {
    el().querySelector<HTMLButtonElement>('app-cohort-xp-timeline button.toggle')?.click();
    await settle();
  }

  /** The reads of a cohort, in the order the page makes them. */
  function reads(cohortId: string): {
    summary: TestRequest;
    progress: TestRequest;
    xp: TestRequest;
    community: TestRequest;
  } {
    return {
      summary: http.expectOne(summaryUrl(cohortId)),
      progress: http.expectOne(progressUrl(cohortId)),
      xp: http.expectOne(req => req.url === timelineUrl(cohortId)),
      community: http.expectOne(communityUrl(cohortId)),
    };
  }

  /** Answers the reads of a cohort with good data. */
  function answerAll(cohortId: string): void {
    const { summary, progress, xp, community } = reads(cohortId);
    summary.flush(wireSummary(cohortId));
    progress.flush(wireProgress(cohortId));
    xp.flush(wireTimeline(cohortId));
    community.flush(wireCommunity(cohortId));
  }

  beforeEach(async () => {
    routeCohort = new BehaviorSubject(convertToParamMap({ cohortId: 'cohort-a' }));
    loadedCohort = signal<{ id: string } | null>({ id: 'cohort-a' });
    canView = signal(true);

    await TestBed.configureTestingModule({
      imports: [CohortDashboardPageComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { parent: { paramMap: routeCohort } } },
        {
          provide: CohortContextFacade,
          useValue: { cohort: loadedCohort, canViewDashboard: canView },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CohortDashboardPageComponent);
  });

  afterEach(() => http.verify());

  it('page_cohortLoadedAndReadable_readsEveryBlockAndDrawsThem', async () => {
    // GIVEN / WHEN
    fixture.detectChanges();
    answerAll('cohort-a');
    await settle();

    // THEN
    expect(text()).toContain('Inscripciones validadas');
    expect(text()).toContain('38');
    expect(text()).toContain('Avance promedio');
    expect(text()).toContain('820,5');
    expect(text()).toContain('XP generada por semana');
    expect(el().querySelector('app-dashboard-accessible-chart')).toBeNull();
    await openXp();
    expect(el().querySelector('app-dashboard-accessible-chart')).not.toBeNull();
  });

  it('page_header_hasTheHelpOfTheSummaryBesideTheTitleAndNotInsideIt', () => {
    // GIVEN / WHEN
    fixture.detectChanges();
    http.match(() => true);

    // THEN: the button is named after the topic and sits next to the heading, never inside it
    const labels = Array.from(
      el().querySelectorAll('.tab-header-title-row app-help-hint button'),
    ).map(button => button.getAttribute('aria-label'));
    expect(labels).toEqual(['Ayuda: Resumen de la cohorte']);
    expect(el().querySelector('h2 app-help-hint')).toBeNull();
  });

  it('page_roadmapReads_useTheCohortAsTheCourseAndAskTheTwelveWeeksInFull', () => {
    // GIVEN / WHEN
    fixture.detectChanges();

    // THEN: never the roadmap id nor the course base, and from/to/granularity always sent
    const { summary, progress, xp } = reads('cohort-a');
    const range = lastIsoWeeksRange(dayInStudentZone());
    expect(xp.request.params.get('granularity')).toBe('week');
    expect(xp.request.params.get('from')).toBe(range.from);
    expect(xp.request.params.get('to')).toBe(range.to);
    summary.flush(wireSummary('cohort-a'));
    progress.flush(wireProgress('cohort-a'));
    xp.flush(wireTimeline('cohort-a'));
  });

  it('page_cohortOfTheUrlNotLoadedYet_sendsNothingAndKeepsEveryBlockLoading', () => {
    // GIVEN: the shared context still holds another cohort
    loadedCohort.set({ id: 'cohort-previous' });

    // WHEN
    fixture.detectChanges();

    // THEN
    http.expectNone(() => true);
    expect(el().querySelectorAll('[role="status"]').length).toBe(4);
  });

  it('page_userCannotReadTheSummary_sendsNothing', () => {
    // GIVEN
    canView.set(false);

    // WHEN
    fixture.detectChanges();

    // THEN
    http.expectNone(() => true);
  });

  it('page_cohortChanges_dropsEveryOldNumberAndAsksNothingUntilTheNewCohortIsLoaded', async () => {
    // GIVEN: cohort A is on screen with its numbers
    fixture.detectChanges();
    answerAll('cohort-a');
    await settle();
    expect(text()).toContain('820,5');
    expect(communityText()).toContain('Publicaciones: 64 · Preguntas sin responder: 5');

    // WHEN: the URL moves to B while the context still holds A
    routeCohort.next(convertToParamMap({ cohortId: 'cohort-b' }));
    await settle();

    // THEN: nothing of A stays, and nothing is read for B yet
    http.expectNone(() => true);
    expect(text()).not.toContain('Inscripciones validadas');
    expect(text()).not.toContain('820,5');
    expect(communityText()).not.toContain('Publicaciones: 64');
    expect(el().querySelector('app-dashboard-accessible-chart')).toBeNull();

    // WHEN: B finishes loading in the context
    loadedCohort.set({ id: 'cohort-b' });
    fixture.detectChanges();
    const next = reads('cohort-b');
    next.summary.flush(wireSummary('cohort-b', 7));
    next.progress.flush(wireProgress('cohort-b', 111.5));
    next.xp.flush(wireTimeline('cohort-b'));
    next.community.flush(wireCommunity('cohort-b', 23, 2));
    await settle();

    // THEN
    expect(text()).toContain('111,5');
    expect(text()).not.toContain('820,5');
    expect(communityText()).toContain('Publicaciones: 23 · Preguntas sin responder: 2');
    expect(communityText()).not.toContain('Publicaciones: 64');
  });

  it('page_previousCohortStillInFlight_isCancelledAndNeverReplacesTheNewOne', async () => {
    // GIVEN: A is requested, and the user moves to B before A answers
    fixture.detectChanges();
    const late = reads('cohort-a');
    routeCohort.next(convertToParamMap({ cohortId: 'cohort-b' }));
    loadedCohort.set({ id: 'cohort-b' });
    fixture.detectChanges();
    await settle();

    // WHEN: B is answered
    const next = reads('cohort-b');
    next.summary.flush(wireSummary('cohort-b', 7));
    next.progress.flush(wireProgress('cohort-b', 111.5));
    next.xp.flush(wireTimeline('cohort-b'));
    next.community.flush(wireCommunity('cohort-b', 23, 2));
    await settle();

    // THEN
    expect(late.summary.cancelled).toBe(true);
    expect(late.progress.cancelled).toBe(true);
    expect(late.xp.cancelled).toBe(true);
    expect(late.community.cancelled).toBe(true);
    expect(text()).toContain('111,5');
    expect(text()).not.toContain('820,5');
    expect(communityText()).toContain('Publicaciones: 23 · Preguntas sin responder: 2');
    expect(communityText()).not.toContain('Publicaciones: 64');
  });

  it('page_answerNamingAnotherCohort_isNotDrawnAndTheOtherBlocksStayUsable', async () => {
    // GIVEN / WHEN: the Roadmap progress names a cohort different from the one asked
    fixture.detectChanges();
    const { summary, progress, xp } = reads('cohort-a');
    summary.flush(wireSummary('cohort-a'));
    progress.flush(wireProgress('cohort-x', 999.5));
    xp.flush(wireTimeline('cohort-a'));
    await settle();

    // THEN
    expect(text()).not.toContain('999,5');
    expect(text()).toContain('No pudimos cargar el avance');
    expect(text()).toContain('Inscripciones validadas');
    await openXp();
    expect(el().querySelector('app-dashboard-accessible-chart')).not.toBeNull();
  });

  it('page_coursesForbiddenButRoadmapAnswers_failsOnlyTheCoursesBlock', async () => {
    // GIVEN / WHEN
    fixture.detectChanges();
    const { summary, progress, xp } = reads('cohort-a');
    summary.flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    progress.flush(wireProgress('cohort-a'));
    xp.flush(wireTimeline('cohort-a'));
    await settle();

    // THEN
    expect(text()).toContain('No tenés acceso a este resumen');
    expect(text()).toContain('820,5');
    await openXp();
    expect(el().querySelector('app-dashboard-accessible-chart')).not.toBeNull();
  });

  it('page_roadmapRefusesAProfessorWhoDoesNotOwnTheCohort_failsOnlyTheRoadmapBlocks', async () => {
    // GIVEN / WHEN: Courses lets the professor in, Roadmap answers 403 to both of its reads
    fixture.detectChanges();
    const { summary, progress, xp } = reads('cohort-a');
    summary.flush(wireSummary('cohort-a'));
    progress.flush({ title: 'course.not-owner' }, { status: 403, statusText: 'Forbidden' });
    xp.flush({ title: 'course.not-owner' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    // THEN
    expect(text()).toContain('Inscripciones validadas');
    expect(text()).toContain('No tenés acceso a este avance');
    expect(text()).toContain('No tenés acceso a la XP semanal');
    expect(el().querySelectorAll('app-error-state button').length).toBe(0);
  });

  it('page_roadmapUnavailable_showsRetryAndRetryingReadsOnlyThatBlockAgain', async () => {
    // GIVEN: the weekly XP fails with a 503 and the rest is fine
    fixture.detectChanges();
    const { summary, progress, xp } = reads('cohort-a');
    summary.flush(wireSummary('cohort-a'));
    progress.flush(wireProgress('cohort-a'));
    xp.flush({ title: 'Unavailable' }, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    expect(text()).toContain('No pudimos cargar la XP semanal');

    // WHEN
    el().querySelector<HTMLButtonElement>('app-error-state button')?.click();
    fixture.detectChanges();

    // THEN: only the series is asked again
    http.expectOne(req => req.url === timelineUrl('cohort-a')).flush(wireTimeline('cohort-a'));
    await settle();
    expect(text()).not.toContain('No pudimos cargar la XP semanal');
    await openXp();
    expect(el().querySelector('app-dashboard-accessible-chart')).not.toBeNull();
  });

  it('page_coursesServerError_showsRetryAndRetryReadsAgain', async () => {
    // GIVEN
    fixture.detectChanges();
    const { summary, progress, xp } = reads('cohort-a');
    summary.flush({ title: 'Unavailable' }, { status: 503, statusText: 'Service Unavailable' });
    progress.flush(wireProgress('cohort-a'));
    xp.flush(wireTimeline('cohort-a'));
    await settle();
    expect(text()).toContain('No pudimos cargar el resumen');

    // WHEN
    el().querySelector<HTMLButtonElement>('app-error-state button')?.click();
    fixture.detectChanges();
    http.expectOne(summaryUrl('cohort-a')).flush(wireSummary('cohort-a'));
    await settle();

    // THEN
    expect(text()).toContain('Inscripciones validadas');
    expect(text()).not.toContain('No pudimos cargar el resumen');
  });

  it('page_communityAnswers_drawsItsBlockLastWithTheNumbersOfTheCohort', async () => {
    // GIVEN / WHEN
    fixture.detectChanges();
    answerAll('cohort-a');
    await settle();

    // THEN
    const sections = el().querySelector('.sections')?.children;
    expect(sections?.[sections.length - 1]?.tagName.toLowerCase()).toBe(
      'app-cohort-community-summary',
    );
    const block = el().querySelector('app-cohort-community-summary');
    expect(block?.textContent).toContain('Publicaciones: 64 · Preguntas sin responder: 5');
    expect(block?.textContent).toContain('2 h');
  });

  it('page_communityNotProvisioned_isANeutralNoticeAndTheOtherBlocksStayUsable', async () => {
    // GIVEN / WHEN: the community of the cohort was not provisioned yet
    fixture.detectChanges();
    const { summary, progress, xp, community } = reads('cohort-a');
    summary.flush(wireSummary('cohort-a'));
    progress.flush(wireProgress('cohort-a'));
    xp.flush(wireTimeline('cohort-a'));
    community.flush({ code: 'NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();

    // THEN
    const block = el().querySelector('app-cohort-community-summary');
    expect(block?.querySelector('app-error-state')).toBeNull();
    expect(block?.textContent).toContain('La comunidad de esta cohorte todavía no está activa');
    expect(el().querySelectorAll('app-error-state').length).toBe(0);
    expect(text()).toContain('820,5');
  });

  it('page_communityForbidden_failsOnlyTheCommunityBlockWithoutRetry', async () => {
    // GIVEN / WHEN
    fixture.detectChanges();
    const { summary, progress, xp, community } = reads('cohort-a');
    summary.flush(wireSummary('cohort-a'));
    progress.flush(wireProgress('cohort-a'));
    xp.flush(wireTimeline('cohort-a'));
    community.flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    // THEN
    expect(text()).toContain('No tenés acceso a la actividad de la comunidad');
    expect(text()).toContain('Inscripciones validadas');
    expect(el().querySelectorAll('app-error-state button').length).toBe(0);
  });

  it('page_communityAnswerNamingAnotherCohort_failsOnlyTheCommunityBlockWithoutItsNumbers', async () => {
    // GIVEN / WHEN: Community answers the numbers of a cohort different from the one asked
    fixture.detectChanges();
    const { summary, progress, xp, community } = reads('cohort-a');
    summary.flush(wireSummary('cohort-a'));
    progress.flush(wireProgress('cohort-a'));
    xp.flush(wireTimeline('cohort-a'));
    community.flush(wireCommunity('cohort-x', 999, 77));
    await settle();

    // THEN
    expect(communityText()).toContain('No pudimos cargar la actividad de la comunidad');
    expect(text()).not.toContain('999');
    expect(text()).not.toContain('77');
    expect(el().querySelector('app-cohort-community-summary generic-stat')).toBeNull();
    expect(text()).toContain('Inscripciones validadas');
    expect(text()).toContain('820,5');
    expect(el().querySelectorAll('app-error-state').length).toBe(1);
  });

  it('page_communityUnavailable_retryReadsOnlyTheCommunityAgain', async () => {
    // GIVEN
    fixture.detectChanges();
    const { summary, progress, xp, community } = reads('cohort-a');
    summary.flush(wireSummary('cohort-a'));
    progress.flush(wireProgress('cohort-a'));
    xp.flush(wireTimeline('cohort-a'));
    community.flush({ title: 'Unavailable' }, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    expect(text()).toContain('No pudimos cargar la actividad de la comunidad');

    // WHEN
    el()
      .querySelector<HTMLButtonElement>('app-cohort-community-summary app-error-state button')
      ?.click();
    fixture.detectChanges();

    // THEN
    http.expectOne(communityUrl('cohort-a')).flush(wireCommunity('cohort-a'));
    await settle();
    expect(text()).not.toContain('No pudimos cargar la actividad de la comunidad');
  });
});
