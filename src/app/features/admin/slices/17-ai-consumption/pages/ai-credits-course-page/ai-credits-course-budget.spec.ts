import { afterEach, describe, expect, it, vi } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';

import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import {
  BUDGET_COURSE as COURSE,
  OTHER_BUDGET_COURSE as OTHER,
  budgetFixture,
  poolFixture,
} from '../../testing/course-budget.fixture';
import summary from '../../testing/credits/course-summary.json';
import { AiCreditsCoursePageComponent } from './ai-credits-course-page.component';

const BASE = `/api/llm/courses/${COURSE}/ai-budget`;
const PUT = `/api/llm/admin/courses/${COURSE}/ai-budget`;
const SUMMARY = `/api/llm/courses/${COURSE}/ai-consumption/credits`;

describe('ADMIN course budget workflow', () => {
  let fixture: ComponentFixture<AiCreditsCoursePageComponent>;
  let http: HttpTestingController;
  const allowed = signal(true);
  const toast = { success: vi.fn(), info: vi.fn() };
  const page = () => fixture.componentInstance;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function step(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    fixture.detectChanges();
  }
  async function settle(): Promise<void> {
    await fixture.whenStable();
    step();
  }
  function reads(total = '10.0000', version = 1, course = COURSE): void {
    http
      .expectOne(`/api/llm/courses/${course}/ai-budget`)
      .flush(budgetFixture(course, total, version));
    http
      .expectOne(`/api/llm/courses/${course}/ai-budget/credits`)
      .flush(poolFixture(course, version));
  }
  async function setup(total = '10.0000', version = 1): Promise<void> {
    allowed.set(true);
    toast.success.mockClear();
    toast.info.mockClear();
    TestBed.configureTestingModule({
      imports: [AiCreditsCoursePageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeI18n(),
        provideRouter([]),
        { provide: PermissionsService, useValue: { can: () => allowed() } },
        { provide: ToastService, useValue: toast },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ course: COURSE }) } },
        },
        {
          provide: AdminCourseCatalogService,
          useValue: {
            names: signal(
              new Map([
                [COURSE, 'Curso Demo'],
                [OTHER, 'Otro Demo'],
              ]),
            ),
            entries: signal(
              [COURSE, OTHER].map(id => ({
                id,
                name: id === COURSE ? 'Curso Demo' : 'Otro Demo',
                status: 'ACTIVE',
                startDate: '2026-03-02',
                endDate: '2026-07-10',
              })),
            ),
            state: signal('ready'),
            ensureLoaded: vi.fn(),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AiCreditsCoursePageComponent);
    step();
    reads(total, version);
    http.expectOne(SUMMARY).flush({ ...summary, course_cohort_id: COURSE });
    await settle();
  }
  async function open(total = '10.0000', version = 1): Promise<void> {
    page().openBudgetEditor();
    step();
    expect(page().budgetEditorOpen()).toBe(false);
    reads(total, version);
    await settle();
    expect(page().budgetEditorOpen()).toBe(true);
  }
  async function review(total = '15.0000', current = '10.0000', version = 1): Promise<void> {
    page().reviewBudget({ totalUsd: total, reason: 'Ampliación autorizada' });
    step();
    reads(current, version);
    await settle();
  }
  afterEach(() => http?.verify({ ignoreCancelled: true }));

  it('shows exactly two budget metrics independently of student balances', async () => {
    await setup();
    expect(page().budgetDistributable()).toBe('600.000');
    expect(page().summaryData()?.financial.balance.available.credits).toBe('42000');
    const section = (fixture.nativeElement as HTMLElement).querySelector('generic-section-card');
    expect(section?.querySelectorAll('generic-stat')).toHaveLength(2);
    expect(section?.textContent).toContain('US$ 10,00');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-admin-credit-token-usage'),
    ).toBeNull();
    expect(text()).not.toContain('admin.aiConsumption.credits.period.title');
  });

  it('titles the first budget confirmation as configuration', async () => {
    await setup('0.0000', 0);
    await open('0.0000', 0);
    await review('1.5000', '0.0000', 0);
    expect(page().budgetPhase()).toBe('confirming');
    expect(text()).toContain('admin.aiConsumption.credits.budget.configure');
  });

  it('sends an absolute total once after confirmation and refreshes all three reads', async () => {
    await setup();
    await open();
    await review();
    expect(page().budgetPhase()).toBe('confirming');
    expect(
      page()
        .budgetConfirmation()
        .map(item => item.value),
    ).toContain('US$ 15,00');
    expect(toast.success).not.toHaveBeenCalled();
    page().confirmBudgetChange();
    page().confirmBudgetChange();
    const request = http.expectOne(PUT);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ total_usd: '15.0000', reason: 'Ampliación autorizada' });
    expect(request.request.headers.has('Idempotency-Key')).toBe(false);
    expect(page().budgetLocked()).toBe(true);
    request.flush(budgetFixture(COURSE, '15.0000', 2));
    step();
    reads('15.0000', 2);
    http.expectOne(SUMMARY).flush({ ...summary, course_cohort_id: COURSE });
    await settle();
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(page().budgetEditorOpen()).toBe(false);
    expect(page().budgetTotalText()).toBe('US$ 15,00');
  });

  it('does not open confirmation with stale preflight values', async () => {
    await setup();
    await open();
    page().reviewBudget({ totalUsd: '15.0000', reason: 'Motivo' });
    step();
    http.expectOne(BASE).flush(budgetFixture(COURSE, '10.0000', 1));
    step();
    expect(page().budgetPhase()).toBe('reviewing');
    http.expectOne(BASE + '/credits').flush(poolFixture());
    await settle();
    expect(page().budgetPhase()).toBe('confirming');
    http.expectNone(PUT);
  });

  it.each([
    ['12.0000', 2],
    ['10.0000', 3],
  ] as const)(
    'requires a new review after observable concurrent change to %s v%i',
    async (total, version) => {
      await setup();
      await open();
      await review('15.0000', total, version);
      expect(page().budgetPhase()).toBe('editing');
      expect(page().budgetNotice()).toBe('changed');
      expect(page().budgetInitialTotal()).toBe('10.0000');
      page().confirmBudgetChange();
      http.expectNone(PUT);
      await review('15.0000', total, version);
      expect(page().budgetPhase()).toBe('confirming');
    },
  );

  it('does not write the same configured total, but can configure an initial zero', async () => {
    await setup('0.0000', 0);
    await open('0.0000', 0);
    await review('0.0000', '0.0000', 0);
    expect(page().budgetPhase()).toBe('confirming');
    page().confirmBudgetChange();
    http.expectOne(PUT).flush(budgetFixture(COURSE, '0.0000', 1));
    step();
    reads('0.0000', 1);
    http.expectOne(SUMMARY).flush({ ...summary, course_cohort_id: COURSE });
    await settle();
    await open('0.0000', 1);
    await review('0.0000', '0.0000', 1);
    expect(page().budgetNotice()).toBe('unchanged');
    http.expectNone(PUT);
  });

  it('shows the server minimum and preserves the editor without exposing server detail', async () => {
    await setup();
    await open();
    await review('1.0000');
    page().confirmBudgetChange();
    http
      .expectOne(PUT)
      .flush(
        { error: 'invalid_amount', minimum_usd: '8.0000', detail: 'SECRET TECHNICAL DETAIL' },
        { status: 422, statusText: 'Invalid' },
      );
    await settle();
    expect(page().budgetMinimum()).toBe('8.0000');
    expect(page().budgetPhase()).toBe('editing');
    expect(text()).not.toContain('SECRET TECHNICAL DETAIL');
    http.expectNone(PUT);
  });

  it('reconciles a lost response using reads and never claims an unconfirmed write succeeded', async () => {
    await setup();
    await open();
    await review();
    page().confirmBudgetChange();
    http.expectOne(PUT).flush({}, { status: 503, statusText: 'Unavailable' });
    step();
    expect(page().budgetPhase()).toBe('reconciling');
    reads('15.0000', 2);
    await Promise.resolve();
    step();
    expect(page().budgetData()?.totalUsd).toBe('15.0000');
    expect(page().budgetPool()?.version).toBe(2);
    expect(page().budgetLoading()).toBe(false);
    expect(page().budgetReady()).toBe(true);
    expect(page().budgetPhase()).toBe('idle');
    http.expectOne(SUMMARY).flush({ ...summary, course_cohort_id: COURSE });
    await settle();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('admin.aiConsumption.credits.budget.reconciled');
    http.expectNone(PUT);
  });

  it('requires explicit new review when reconciliation reads a different total', async () => {
    await setup();
    await open();
    await review();
    page().confirmBudgetChange();
    http.expectOne(PUT).error(new ProgressEvent('error'));
    step();
    reads('12.0000', 2);
    await settle();
    expect(page().budgetNotice()).toBe('differentResult');
    expect(page().budgetChange()).toBeNull();
    page().confirmBudgetChange();
    http.expectNone(PUT);
    await review('15.0000', '12.0000', 2);
    expect(page().budgetPhase()).toBe('confirming');
  });

  it('locks uncertain submissions and retries only queries if reconciliation fails', async () => {
    await setup();
    await open();
    await review();
    page().confirmBudgetChange();
    http.expectOne(PUT).error(new ProgressEvent('error'));
    step();
    http.expectOne(BASE).flush({}, { status: 503, statusText: 'Unavailable' });
    http.expectOne(BASE + '/credits').flush(poolFixture());
    await settle();
    expect(page().budgetPhase()).toBe('uncertain');
    const original = page().budgetChange();
    page().reviewBudget({ totalUsd: '20.0000', reason: 'Edited' });
    expect(page().budgetChange()).toBe(original);
    page().reloadBudget();
    step();
    reads('10.0000', 1);
    await settle();
    expect(page().budgetPhase()).toBe('editing');
    http.expectNone(PUT);
  });

  it('asks before discarding a draft and never sends it to another cohort', async () => {
    await setup();
    await open();
    page().budgetDirty.set(true);
    page().selectCourse(OTHER);
    expect(page().courseCohortId()).toBe(COURSE);
    page().decideBudgetDiscard(false);
    await settle();
    expect(page().budgetEditorOpen()).toBe(true);
    page().selectCourse(OTHER);
    page().decideBudgetDiscard(true);
    await Promise.resolve();
    step();
    reads('10.0000', 1, OTHER);
    http
      .expectOne(`/api/llm/courses/${OTHER}/ai-consumption/credits`)
      .flush({ ...summary, course_cohort_id: OTHER });
    await settle();
    expect(page().budgetEditorOpen()).toBe(false);
    expect(page().budgetChange()).toBeNull();
    page().confirmBudgetChange();
    http.expectNone(request => request.method === 'PUT');
  });

  it('invalidates pending reads if the route context changes externally', async () => {
    await setup();
    page().openBudgetEditor();
    step();
    const oldBudget = http.expectOne(BASE);
    const oldPool = http.expectOne(BASE + '/credits');
    oldBudget.flush(budgetFixture());
    page().courseCohortId.set(OTHER);
    step();
    expect(oldPool.cancelled).toBe(true);
    reads('10.0000', 1, OTHER);
    http
      .expectOne(`/api/llm/courses/${OTHER}/ai-consumption/credits`)
      .flush({ ...summary, course_cohort_id: OTHER });
    await settle();
    expect(page().budgetEditorOpen()).toBe(false);
    expect(page().budgetPhase()).toBe('idle');
  });

  it('blocks commands after permissions are lost, even with an existing confirmation', async () => {
    await setup();
    await open();
    await review();
    allowed.set(false);
    step();
    page().confirmBudgetChange();
    expect(page().budgetWritable()).toBe(false);
    http.expectNone(PUT);
  });

  it('does not disable budget changes because distributable capacity is zero or negative', async () => {
    await setup();
    page().reloadBudget();
    step();
    http.expectOne(BASE).flush(budgetFixture());
    http.expectOne(BASE + '/credits').flush({
      ...poolFixture(),
      available: { credits: '-1', exact_credits: '-0.100' },
      distributable_credits: '0',
    });
    await settle();
    expect(page().budgetNegative()).toBe(true);
    expect(page().budgetDistributable()).toBe('0');
    expect(page().budgetWritable()).toBe(true);
  });
});
