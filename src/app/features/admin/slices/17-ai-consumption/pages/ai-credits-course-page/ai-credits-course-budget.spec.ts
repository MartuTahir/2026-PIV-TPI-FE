import { afterEach, describe, expect, it, vi } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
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
import {
  ADMIN_CREDITS_POLL_MS,
  AiCreditsCoursePageComponent,
} from './ai-credits-course-page.component';
import { CourseBudgetManagerComponent } from '../course-budget-manager/course-budget-manager.component';
import { CourseCreditEconomyAdminComponent } from '../course-credit-economy-admin/course-credit-economy-admin.component';

/** The economy block reads the V2 funding position on its own and has its own spec. */
@Component({ selector: 'app-course-credit-economy-admin', template: '' })
class EconomyAdminStub {
  readonly cohortId = input<string>();
}

const BASE = `/api/llm/courses/${COURSE}/ai-budget`;
const PUT = `/api/llm/admin/courses/${COURSE}/ai-budget`;
const SUMMARY = `/api/llm/courses/${COURSE}/ai-consumption/credits`;

describe('ADMIN course budget workflow', () => {
  let fixture: ComponentFixture<AiCreditsCoursePageComponent>;
  let http: HttpTestingController;
  const allowed = signal(true);
  const toast = { success: vi.fn(), info: vi.fn() };
  const host = (): AiCreditsCoursePageComponent => fixture.componentInstance;
  /** The budget lives in the shared manager, the same one Curso → IA → Créditos shows. */
  const page = (): CourseBudgetManagerComponent =>
    fixture.debugElement.query(By.directive(CourseBudgetManagerComponent))
      .componentInstance as CourseBudgetManagerComponent;
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function step(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    fixture.detectChanges();
  }
  async function settle(): Promise<void> {
    await fixture.whenStable();
    step();
  }
  function reads(
    total = '10.0000',
    version = 1,
    course = COURSE,
    pool: object = poolFixture(course, version),
  ): void {
    http
      .expectOne(`/api/llm/courses/${course}/ai-budget`)
      .flush(budgetFixture(course, total, version));
    http.expectOne(`/api/llm/courses/${course}/ai-budget/credits`).flush(pool);
  }
  async function setup(total = '10.0000', version = 1, pool?: object): Promise<void> {
    allowed.set(true);
    toast.success.mockClear();
    toast.info.mockClear();
    TestBed.configureTestingModule({
      imports: [AiCreditsCoursePageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeI18n(),
        provideSystemSettingsTesting(),
        provideRouter([]),
        {
          provide: PermissionsService,
          // Only the course budget capability opens the editor, never another admin one.
          useValue: {
            can: (capability: string): boolean =>
              capability === 'manageCourseAiBudget' && allowed(),
          },
        },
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
    }).overrideComponent(AiCreditsCoursePageComponent, {
      remove: { imports: [CourseCreditEconomyAdminComponent] },
      add: { imports: [EconomyAdminStub] },
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AiCreditsCoursePageComponent);
    step();
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-skeleton').length,
    ).toBeGreaterThan(0);
    reads(total, version, COURSE, pool);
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
    expect(host().summaryData()?.financial.balance.available.credits).toBe('42000');
    const section = (fixture.nativeElement as HTMLElement).querySelector('generic-section-card');
    expect(section?.querySelectorAll('generic-stat')).toHaveLength(2);
    expect(section?.textContent).toContain('US$ 10,00');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-admin-credit-token-usage'),
    ).toBeNull();
    expect(text()).not.toContain('admin.aiConsumption.credits.period.title');
  });

  it('reads the pool and the accounts again on its own, but never the budget while it is edited', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await setup();
      // Nothing to press: a top-up a teacher makes shows up on the next poll.
      vi.advanceTimersByTime(ADMIN_CREDITS_POLL_MS);
      step();
      reads('10.0000', 1);
      http.expectOne(SUMMARY).flush({ ...summary, course_cohort_id: COURSE });
      await settle();
      expect(page().budgetDistributable()).toBe('600.000');
      // While the admin edits the budget, only the accounts are read again.
      await open();
      vi.advanceTimersByTime(ADMIN_CREDITS_POLL_MS);
      step();
      http.expectNone(BASE);
      http.expectNone(`${BASE}/credits`);
      http.expectOne(SUMMARY).flush({ ...summary, course_cohort_id: COURSE });
      await settle();
      expect(page().budgetEditorOpen()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells the version of the total and when it was set, only once the service sends the date', async () => {
    await setup();
    expect(text()).not.toContain('admin.aiConsumption.credits.budget.revision');
    page().reloadBudget();
    step();
    http.expectOne(BASE).flush({
      ...budgetFixture(COURSE, '10.0000', 3),
      updated_by: '99999999-9999-4999-8999-999999999999',
      updated_at: '2026-11-07T12:00:00Z',
    });
    http.expectOne(`${BASE}/credits`).flush(poolFixture(COURSE, 3));
    await settle();
    expect(page().budgetRevision()).toBe('admin.aiConsumption.credits.budget.revision');
    expect(text()).toContain('admin.aiConsumption.credits.budget.revision');
    // The author is an id: it stays out until it can be named.
    expect(text()).not.toContain('99999999-9999');
  });

  it('prioritizes the course, metrics and action before the collapsed detail and policy', async () => {
    await setup();
    const host = fixture.nativeElement as HTMLElement;
    const budget = host.querySelector('generic-section-card')!;
    const picker = host.querySelector('app-course-picker')!;
    const metrics = budget.querySelector('.stats')!;
    const action = budget.querySelector('[data-budget-action]')!;
    const detail = budget.querySelector('generic-disclosure')!;
    const policy = [...host.querySelectorAll('generic-disclosure')].find(element =>
      element.textContent?.includes('admin.aiConsumption.credits.policy.title'),
    )!;
    for (const [before, after] of [
      [picker, budget],
      [metrics, action],
      [action, detail],
      [detail, policy],
    ]) {
      expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    }
    expect(detail.querySelector('button')?.getAttribute('aria-expanded')).toBe('false');
    expect(detail.querySelector('app-help-hint')).not.toBeNull();
    http.expectNone('/api/llm/admin/consumption/credit-policy');

    await open();
    const editor = budget.querySelector('app-course-budget-editor')!;
    expect(editor.compareDocumentPosition(detail) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('shows the pool detail as sent: fractions with their exact value and a negative available', async () => {
    await setup('10.0000', 3, {
      ...poolFixture(COURSE, 3),
      allocated: { credits: '300000', exact_credits: '300000.500' },
      available: { credits: '-1', exact_credits: '-1.000' },
    });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('generic-skeleton')).toHaveLength(0);
    expect(host.querySelector('generic-disclosure generic-data-list')).not.toBeNull();
    expect(
      page()
        .budgetPoolDetail()
        .map(item => item.value),
    ).toEqual(['admin.aiConsumption.credits.budget.pool.exact', '100.000', '-1']);
    expect(
      page()
        .budgetAuditDetail()
        .map(item => item.value),
    ).toEqual(['3', '26/10/2026 21:00']);
    const audit = [...host.querySelectorAll('generic-disclosure')].find(element =>
      element.textContent?.includes('admin.aiConsumption.credits.budget.pool.auditTitle'),
    )!;
    expect(audit.querySelector('button')?.getAttribute('aria-expanded')).toBe('false');
    // The audit data closes the budget section, after the pool detail, on both routes.
    expect(audit.closest('app-course-budget-manager')).not.toBeNull();
    const poolDetail = [...host.querySelectorAll('generic-disclosure')].find(element =>
      element.textContent?.includes('admin.aiConsumption.credits.budget.pool.title'),
    )!;
    expect(poolDetail.compareDocumentPosition(audit) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(
      0,
    );
    expect(page().budgetNegative()).toBe(true);
    expect(page().budgetZero()).toBe(false);
  });

  it('tells a budget configured at zero apart from a course without budget', async () => {
    const zero = { credits: '0', exact_credits: '0.000' };
    await setup('0.0000', 2, {
      ...poolFixture(COURSE, 2),
      total: zero,
      allocated: zero,
      committed_outside_allocations: zero,
      available: zero,
      distributable_credits: '0',
    });
    expect(page().budgetZero()).toBe(true);
    expect(text()).toContain('admin.aiConsumption.credits.budget.zero');
    expect(text()).not.toContain('admin.aiConsumption.credits.budget.notConfigured');
    expect(text()).toContain('admin.aiConsumption.credits.budget.modify');
  });

  it.each(['allocated', 'committed_outside_allocations', 'as_of'])(
    'shows a read error for a pool without %s instead of rendering incomplete amounts',
    async field => {
      await setup('10.0000', 1, { ...poolFixture(), [field]: undefined });
      expect(page().budgetReady()).toBe(false);
      expect(page().budgetProblem()).toBeTruthy();
      expect(text()).toContain('admin.aiConsumption.credits.budget.readFailed');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-budget-action]'),
      ).toBeNull();
      page().openBudgetEditor();
      expect(page().budgetEditorOpen()).toBe(false);
      http.expectNone(PUT);
    },
  );

  it('offers to configure a course without budget from its empty state, with no zero notice', async () => {
    await setup('0.0000', 0);
    const host = fixture.nativeElement as HTMLElement;
    expect(page().budgetZero()).toBe(false);
    expect(host.querySelector('generic-empty-state [data-budget-action]')).not.toBeNull();
    expect(text()).not.toContain('admin.aiConsumption.credits.budget.zero');
    expect(host.querySelector('generic-disclosure generic-data-list')).toBeNull();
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

  it('closes the editor when teachers fund the course and never retries the total', async () => {
    await setup();
    await open();
    await review();
    page().confirmBudgetChange();
    http.expectOne(PUT).flush(
      {
        status: 409,
        code: 'economic_contract_upgrade_required',
        params: {},
        errors: [],
        detail: 'SECRET TECHNICAL DETAIL',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();
    expect(page().budgetNotice()).toBe('contributionsManaged');
    expect(page().budgetPhase()).toBe('idle');
    expect(page().budgetEditorOpen()).toBe(false);
    expect(text()).toContain('admin.aiConsumption.credits.budget.contributionsManaged');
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
    // Still the previous version: the write has not landed yet, so the result stays unknown.
    reads('10.0000', 1);
    await settle();
    expect(page().budgetPhase()).toBe('uncertain');
    expect(page().budgetChange()).toBe(original);
    http.expectNone(PUT);
  });

  it('keeps a timed-out write uncertain until it lands, instead of calling the total different', async () => {
    await setup();
    await open();
    await review();
    page().confirmBudgetChange();
    http.expectOne(PUT).flush({}, { status: 503, statusText: 'Unavailable' });
    step();
    reads('10.0000', 1);
    await settle();
    expect(page().budgetPhase()).toBe('uncertain');
    expect(page().budgetNotice()).toBe('uncertain');
    expect(text()).toContain('admin.aiConsumption.credits.budget.checkResult');
    // The write lands later: checking again confirms it, with no second change.
    page().reloadBudget();
    step();
    reads('15.0000', 2);
    await Promise.resolve();
    step();
    http.expectOne(SUMMARY).flush({ ...summary, course_cohort_id: COURSE });
    await settle();
    expect(toast.info).toHaveBeenCalledWith('admin.aiConsumption.credits.budget.reconciled');
    expect(page().budgetPhase()).toBe('idle');
    http.expectNone(PUT);
  });

  it('tells a failed read once, through the error state of the budget', async () => {
    await setup();
    page().openBudgetEditor();
    step();
    http.expectOne(BASE).flush({}, { status: 503, statusText: 'Unavailable' });
    http.expectOne(BASE + '/credits').flush(poolFixture());
    await settle();
    expect(page().budgetNotice()).toBe('');
    expect(text().split('admin.aiConsumption.credits.budget.readFailed')).toHaveLength(2);
  });

  it('offers a single way to check an uncertain write when its check fails too', async () => {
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
    expect(text()).toContain('admin.aiConsumption.credits.budget.uncertain');
    expect(text()).not.toContain('admin.aiConsumption.credits.budget.checkResult');
  });

  it('never traps the admin behind a read, and holds them only while a write is in flight', async () => {
    await setup();
    page().openBudgetEditor();
    step();
    expect(page().budgetPhase()).toBe('opening');
    await expect(page().canLeave()).resolves.toBe(true);
    reads();
    await settle();

    page().reviewBudget({ totalUsd: '15.0000', reason: 'Motivo' });
    step();
    expect(page().budgetPhase()).toBe('reviewing');
    const leaving = page().canLeave();
    expect(page().budgetDiscardOpen()).toBe(true);
    page().decideBudgetDiscard(false);
    await expect(leaving).resolves.toBe(false);
    reads();
    await settle();

    expect(page().budgetPhase()).toBe('confirming');
    page().confirmBudgetChange();
    expect(page().budgetPhase()).toBe('saving');
    await expect(page().canLeave()).resolves.toBe(false);
    http.expectOne(PUT).flush(budgetFixture(COURSE, '15.0000', 2));
    step();
    reads('15.0000', 2);
    http.expectOne(SUMMARY).flush({ ...summary, course_cohort_id: COURSE });
    await settle();
  });

  it('closes a pending confirmation before deciding whether the admin can leave', async () => {
    await setup();
    await open();
    await review();
    expect(page().budgetPhase()).toBe('confirming');
    await expect(page().canLeave()).resolves.toBe(true);
    expect(page().budgetPhase()).toBe('editing');
    http.expectNone(PUT);
  });

  it('asks before discarding a draft and never sends it to another cohort', async () => {
    await setup();
    await open();
    page().budgetDirty.set(true);
    host().selectCourse(OTHER);
    expect(host().courseCohortId()).toBe(COURSE);
    page().decideBudgetDiscard(false);
    await settle();
    expect(page().budgetEditorOpen()).toBe(true);
    host().selectCourse(OTHER);
    page().decideBudgetDiscard(true);
    // The switch waits for the budget, then for the economy panel (nothing typed there).
    await new Promise(resolve => setTimeout(resolve));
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
    host().courseCohortId.set(OTHER);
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
