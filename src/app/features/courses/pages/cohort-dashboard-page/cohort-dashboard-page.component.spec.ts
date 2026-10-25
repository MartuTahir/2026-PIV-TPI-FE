import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortDashboardPageComponent } from './cohort-dashboard-page.component';

const summaryUrl = (cohortId: string): string => `/api/course/course-cohorts/${cohortId}/summary`;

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

describe('CohortDashboardPageComponent', () => {
  let fixture: ComponentFixture<CohortDashboardPageComponent>;
  let http: HttpTestingController;
  let routeCohort: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let loadedCohort: WritableSignal<{ id: string } | null>;
  let canView: WritableSignal<boolean>;

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => el().textContent ?? '';

  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
    fixture.detectChanges();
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

  it('page_cohortLoadedAndReadable_readsItsSummaryAndDrawsTheCounts', async () => {
    // GIVEN / WHEN
    fixture.detectChanges();
    http.expectOne(summaryUrl('cohort-a')).flush(wireSummary('cohort-a'));
    await settle();

    // THEN
    expect(text()).toContain('Matrícula');
    expect(text()).toContain('Inscripciones validadas');
    expect(text()).toContain('38');
  });

  it('page_cohortOfTheUrlNotLoadedYet_sendsNothingAndKeepsLoading', () => {
    // GIVEN: the shared context still holds another cohort
    loadedCohort.set({ id: 'cohort-previous' });

    // WHEN
    fixture.detectChanges();

    // THEN
    http.expectNone(() => true);
    expect(el().querySelector('[role="status"]')?.textContent).toContain('Cargando el resumen');
  });

  it('page_userCannotReadTheSummary_sendsNothing', () => {
    // GIVEN
    canView.set(false);

    // WHEN
    fixture.detectChanges();

    // THEN
    http.expectNone(() => true);
  });

  it('page_cohortChanges_dropsTheOldNumbersAndAsksNothingUntilTheNewCohortIsLoaded', async () => {
    // GIVEN: cohort A is on screen with its numbers
    fixture.detectChanges();
    http.expectOne(summaryUrl('cohort-a')).flush(wireSummary('cohort-a', 38));
    await settle();
    expect(text()).toContain('38');

    // WHEN: the URL moves to B while the context still holds A
    routeCohort.next(convertToParamMap({ cohortId: 'cohort-b' }));
    await settle();

    // THEN: nothing of A stays, and nothing is read for B yet
    http.expectNone(() => true);
    expect(text()).not.toContain('Inscripciones validadas');

    // WHEN: B finishes loading in the context
    loadedCohort.set({ id: 'cohort-b' });
    fixture.detectChanges();
    http.expectOne(summaryUrl('cohort-b')).flush(wireSummary('cohort-b', 7));
    await settle();

    // THEN
    expect(text()).toContain('Inscripciones validadas');
    expect(text()).not.toContain('38');
  });

  it('page_lateAnswerOfThePreviousCohort_neverReplacesTheNewOne', async () => {
    // GIVEN: A is requested, and the user moves to B before A answers
    fixture.detectChanges();
    const lateRequest = http.expectOne(summaryUrl('cohort-a'));
    routeCohort.next(convertToParamMap({ cohortId: 'cohort-b' }));
    loadedCohort.set({ id: 'cohort-b' });
    fixture.detectChanges();
    await settle();

    // WHEN: B is answered, and then the stale answer of A arrives
    http.expectOne(summaryUrl('cohort-b')).flush(wireSummary('cohort-b', 7));
    await settle();
    expect(lateRequest.cancelled).toBe(true);

    // THEN
    expect(text()).toContain('7');
    expect(text()).not.toContain('38');
  });

  it('page_answerForAnotherCohort_isNotDrawn', async () => {
    // GIVEN / WHEN: the body names a cohort different from the one asked
    fixture.detectChanges();
    http.expectOne(summaryUrl('cohort-a')).flush(wireSummary('cohort-x', 99));
    await settle();

    // THEN
    expect(text()).not.toContain('99');
    expect(text()).toContain('No pudimos cargar el resumen');
  });

  it('page_forbidden_saysThereIsNoAccessAndOffersNoRetry', async () => {
    // GIVEN / WHEN
    fixture.detectChanges();
    http
      .expectOne(summaryUrl('cohort-a'))
      .flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    // THEN
    expect(text()).toContain('No tenés acceso a este resumen');
    expect(el().querySelector('app-error-state button')).toBeNull();
  });

  it('page_serverError_showsTheErrorAndRetryReadsAgain', async () => {
    // GIVEN
    fixture.detectChanges();
    http
      .expectOne(summaryUrl('cohort-a'))
      .flush({ title: 'Unavailable' }, { status: 503, statusText: 'Service Unavailable' });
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
});
