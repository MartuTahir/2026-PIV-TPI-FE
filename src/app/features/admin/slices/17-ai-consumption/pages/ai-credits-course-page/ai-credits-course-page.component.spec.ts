import { afterEach, describe, expect, it, vi } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef, Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import en from '../../../../../../../assets/i18n/en.json';
import es from '../../../../../../../assets/i18n/es.json';
import pt from '../../../../../../../assets/i18n/pt.json';
import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../../../core/services/permissions.service';

import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { creditUsdText } from '../../data-access/admin-ai-credit-format';
import course from '../../testing/credits/course-summary.json';
import policy from '../../testing/credits/admin-policy.json';
import { budgetFixture, poolFixture } from '../../testing/course-budget.fixture';
import { CourseCreditEconomyAdminComponent } from '../course-credit-economy-admin/course-credit-economy-admin.component';
import { AiCreditsCoursePageComponent } from './ai-credits-course-page.component';

/** The economy block reads the V2 funding position on its own and has its own spec. */
@Component({ selector: 'app-course-credit-economy-admin', template: '' })
class EconomyAdminStub {
  readonly cohortId = input<string>();
}

const COURSE = course.course_cohort_id;
const SUMMARY_URL = `/api/llm/courses/${COURSE}/ai-consumption/credits`;
const POLICY_URL = '/api/llm/admin/consumption/credit-policy';
const ZERO = { usd: '0.00000000', credits: '0', exact_credits: '0.000' };

describe('AiCreditsCoursePageComponent', () => {
  let fixture: ComponentFixture<AiCreditsCoursePageComponent>;
  let http: HttpTestingController;

  function setup(
    query: Record<string, string> = {},
    route?: object,
    dictionary: Record<string, string> = {},
  ): void {
    TestBed.configureTestingModule({
      imports: [AiCreditsCoursePageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeI18n(dictionary),
        provideSystemSettingsTesting(),
        provideRouter([]),
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        {
          provide: ActivatedRoute,
          useValue: route ?? { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
        {
          provide: AdminCourseCatalogService,
          useValue: {
            names: signal(new Map([[COURSE, 'Programación IV']])),
            entries: signal([
              {
                id: COURSE,
                name: 'Programación IV',
                status: 'ACTIVE',
                startDate: '2026-03-02',
                endDate: '2026-07-10',
              },
            ]),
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
  }

  afterEach(() => http.verify({ ignoreCancelled: true }));

  /** Renders and lets the resources send their requests, without waiting for the answers. */
  function step(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    // These regression tests exercise the existing summary; budget workflows have their own suite.
    for (const request of http.match(candidate =>
      /\/ai-budget(?:\/credits)?$/.test(candidate.url),
    )) {
      const cohort = /\/courses\/([^/]+)\//.exec(request.request.url)?.[1] ?? COURSE;
      request.flush(
        request.request.url.endsWith('/credits') ? poolFixture(cohort) : budgetFixture(cohort),
      );
    }
    fixture.detectChanges();
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    step();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function expectOne(url: string): TestRequest {
    return http.expectOne(request => request.url === url);
  }

  it('follows the course of the URL in the usage detail when the router reuses the screen', async () => {
    const other = '99999999-9999-4999-8999-999999999999';
    const params = new BehaviorSubject(convertToParamMap({ courseId: COURSE }));
    setup(
      {},
      {
        snapshot: {
          data: { usageDetail: true },
          paramMap: convertToParamMap({ courseId: COURSE }),
          queryParamMap: convertToParamMap({}),
        },
        paramMap: params,
      },
    );
    expectOne(SUMMARY_URL).flush(course);
    await settle();
    expect(fixture.componentInstance.courseCohortId()).toBe(COURSE);

    params.next(convertToParamMap({ courseId: other }));
    step();
    expect(fixture.componentInstance.courseCohortId()).toBe(other);
    expectOne(`/api/llm/courses/${other}/ai-consumption/credits`).flush({
      ...course,
      course_cohort_id: other,
    });
    await settle();
  });

  it('gives the economy block the course being administered', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush(course);
    await settle();
    const block = fixture.debugElement.query(By.directive(EconomyAdminStub))
      .componentInstance as EconomyAdminStub;
    expect(block.cohortId()).toBe(COURSE);
  });

  it('asks for nothing until a course is picked, and never for a student', () => {
    setup();
    expect(text()).toContain('admin.aiConsumption.credits.course.emptyTitle');
    http.expectNone(() => true);
  });

  it('shows the course added up: accounts, balance as sent, usage and features', async () => {
    setup({ course: COURSE });
    const request = expectOne(SUMMARY_URL);
    expect(request.request.params.keys()).toEqual([]);
    request.flush(course);
    await settle();

    const page = fixture.componentInstance;
    expect(text()).toContain('admin.aiConsumption.credits.course.accounts');
    expect(text()).toContain('42.000');
    expect(page.balanceIsZero()).toBe(false);
    expect(page.noAccounts()).toBe(false);
    // The pending attempt is a quality warning visible while the breakdown is closed.
    expect(page.qualityWarnings()).toEqual([{ key: 'pending', count: 1 }]);
    // An incomplete cost shows its known part, marked incomplete, never as the full cost.
    expect(page.physicalCost()).toEqual({
      value: creditUsdText('0.06010000', 'es-AR', ''),
      complete: false,
      unpriced: false,
    });
    expect(page.features().map(feature => feature.key)).toEqual(
      course.physical.domains.map(group => group.key ?? ''),
    );
    expect(text()).not.toContain('aiCredits.');
    http.expectNone(POLICY_URL);
  });

  /** Opens the usage detail of the course ("Consumo por curso"), which shows cost and features. */
  function setupUsageDetail(): void {
    setup(
      {},
      {
        snapshot: {
          data: { usageDetail: true },
          paramMap: convertToParamMap({ courseId: COURSE }),
          queryParamMap: convertToParamMap({}),
        },
        paramMap: new BehaviorSubject(convertToParamMap({ courseId: COURSE })),
      },
    );
  }

  it('asOf_shownInThePlatformTimeZone_carriesNoUtcLabel', async () => {
    // GIVEN the Spanish text of the line and a balance read at 21:16 UTC (18:16 in Córdoba)
    const key = 'admin.aiConsumption.credits.summary.asOf';
    setup({ course: COURSE }, undefined, { [key]: es.admin.aiConsumption.credits.summary.asOf });

    // WHEN
    expectOne(SUMMARY_URL).flush({ ...course, as_of: '2026-11-16T21:16:00Z' });
    await settle();

    // THEN the hour is the one of the platform zone, so the line must not call it UTC
    expect(text()).toContain('Saldo consultado: 16/11/2026 18:16');
    expect(text()).not.toContain('18:16 UTC');
    for (const dictionary of [es, en, pt]) {
      expect(dictionary.admin.aiConsumption.credits.summary.asOf).not.toContain('UTC');
    }
  });

  it('unpricedCost_inAFeatureWithNothingPriced_readsUnpricedInsteadOfZero', async () => {
    // GIVEN the practical grader used a model without a price: cost null, nothing known
    setupUsageDetail();

    // WHEN
    expectOne(SUMMARY_URL).flush(course);
    await settle();

    // THEN its row names it as unpriced; the tutor keeps its exact cost
    const rows = fixture.componentInstance.features();
    const grader = rows.find(row => row.key === 'practical_grader');
    const tutor = rows.find(row => row.key === 'tutor');
    expect(grader?.cost).toBe('admin.aiConsumption.credits.course.costUnpriced');
    expect(grader?.cost).not.toContain('0,00');
    expect(tutor?.cost).toBe(creditUsdText('0.06000000', 'es-AR', ''));
  });

  it('unpricedCost_inTheTotalOfThePeriod_readsUnpricedWithItsReason', async () => {
    // GIVEN a period where no attempt could be priced
    setupUsageDetail();
    const unpriced = structuredClone(course);
    unpriced.physical.totals.costs = {
      ...unpriced.physical.totals.costs,
      cost_usd: null,
      known_cost_usd: '0.00000000',
    };

    // WHEN
    expectOne(SUMMARY_URL).flush(unpriced);
    await settle();

    // THEN the total is not a zero and says why; "incomplete" is for a known part
    expect(fixture.componentInstance.physicalCost()).toEqual({
      value: 'admin.aiConsumption.credits.course.costUnpriced',
      complete: false,
      unpriced: true,
    });
    expect(text()).toContain('admin.aiConsumption.credits.course.costUnpricedHint');
    expect(text()).not.toContain('admin.aiConsumption.credits.course.costIncomplete');
  });

  it('featuresTable_saysItCountsAttempts_notTheCallsOfTheFeaturesScreen', async () => {
    // GIVEN
    setupUsageDetail();

    // WHEN
    expectOne(SUMMARY_URL).flush(course);
    await settle();

    // THEN the measure is named next to the table, in the three languages
    expect(text()).toContain('admin.aiConsumption.credits.course.attemptsNote');
    expect(es.admin.aiConsumption.credits.course.attemptsNote).toContain('«Intentos»');
    expect(es.admin.aiConsumption.credits.course.attemptsNote).toContain('«Llamadas»');
    expect(en.admin.aiConsumption.credits.course.attemptsNote).toContain('Attempts');
    expect(pt.admin.aiConsumption.credits.course.attemptsNote).toContain('«Tentativas»');
  });

  it('shows only the empty state when no accounts or financial amounts are recorded', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush({
      ...course,
      financial: {
        ...course.financial,
        student_accounts: 0,
        balance: Object.fromEntries(Object.keys(course.financial.balance).map(key => [key, ZERO])),
      },
    });
    await settle();
    expect(fixture.componentInstance.balanceIsZero()).toBe(true);
    expect(fixture.componentInstance.noAccounts()).toBe(true);
    expect(text()).toContain('admin.aiConsumption.credits.course.noAccountsTitle');
    const section = (fixture.nativeElement as HTMLElement).querySelector(
      '[aria-labelledby="ai-credits-balance-title"]',
    )!;
    expect(section.querySelector('app-admin-credit-amount')).toBeNull();
    expect(section.querySelector('generic-disclosure')).toBeNull();
  });

  it('keeps zero balances directly visible when student accounts exist', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush({
      ...course,
      financial: {
        ...course.financial,
        balance: Object.fromEntries(Object.keys(course.financial.balance).map(key => [key, ZERO])),
      },
    });
    await settle();
    const section = (fixture.nativeElement as HTMLElement).querySelector(
      '[aria-labelledby="ai-credits-balance-title"]',
    )!;
    expect(section.querySelectorAll('app-admin-credit-amount')).toHaveLength(5);
    expect(section.querySelector('generic-disclosure')).toBeNull();
    // The rounded credits, never three zero decimals that would read as thousands.
    expect(section.textContent).toContain(' 0 ');
    expect(section.textContent).not.toContain('0,000');
    expect(text()).not.toContain('admin.aiConsumption.credits.course.noAccountsTitle');
  });

  it('does not hide reported financial amounts when the account count is zero', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush({
      ...course,
      financial: { ...course.financial, student_accounts: 0 },
    });
    await settle();
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('app-admin-credit-amount'),
    ).toHaveLength(5);
    expect(text()).toContain('42.000');
    expect(text()).not.toContain('42.000,000');
  });

  it('warns about a required amount that came as null and never shows it as zero', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush({
      ...course,
      financial: {
        ...course.financial,
        balance: { ...course.financial.balance, available: null },
      },
    });
    await settle();
    expect(fixture.componentInstance.discrepancies()).toEqual(['balance.available']);
    expect(text()).toContain('admin.aiConsumption.credits.summary.discrepancyTitle');
    expect(text()).toContain('admin.aiConsumption.credits.amount.unknown');
  });

  it('never shows the recorded totals nor the shortfall, so a null one is no discrepancy', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush({
      ...course,
      financial: {
        ...course.financial,
        balance: { ...course.financial.balance, commitment_shortfall: null },
        recorded_totals: { ...course.financial.recorded_totals, top_ups: null },
      },
    });
    await settle();
    expect(fixture.componentInstance.discrepancies()).toEqual([]);
    expect(text()).not.toContain('admin.aiConsumption.credits.totals');
    expect(text()).not.toContain('admin.aiConsumption.credits.balance.commitmentShortfall');
    expect(text()).not.toContain('admin.aiConsumption.credits.summary.discrepancyTitle');
  });

  it.each([401, 403, 503])('shows no course data after a %i', async status => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush({ status }, { status, statusText: 'Error' });
    await settle();
    expect(fixture.componentInstance.summaryData()).toBeUndefined();
    expect(text()).not.toContain('42.000');
  });

  it('reads the summary again on retry, and only the summary', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush({ status: 503 }, { status: 503, statusText: 'Unavailable' });
    await settle();
    fixture.componentInstance.reloadSummary();
    step();
    expectOne(SUMMARY_URL).flush(course);
    await settle();
    expect(text()).toContain('42.000');
  });

  it('puts the ghost clear before the primary apply in the period filter', async () => {
    // The period filter lives in the usage detail; the budget screen has none.
    setup(
      {},
      {
        snapshot: {
          data: { usageDetail: true },
          paramMap: convertToParamMap({ courseId: COURSE }),
          queryParamMap: convertToParamMap({}),
        },
        paramMap: new BehaviorSubject(convertToParamMap({ courseId: COURSE })),
      },
    );
    expectOne(SUMMARY_URL).flush(course);
    await settle();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.filters generic-button'),
    );

    expect(buttons.map(button => button.textContent?.trim())).toEqual([
      'admin.aiConsumption.credits.period.clear',
      'admin.aiConsumption.credits.period.apply',
    ]);
    expect(buttons[0].querySelector('button')?.classList.contains('tpi-btn-ghost')).toBe(true);
    expect(buttons[1].querySelector('button')?.classList.contains('tpi-btn-primary')).toBe(true);
  });

  it('rejects half a period and sends a valid one', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush(course);
    await settle();

    const page = fixture.componentInstance;
    page.fromDraft.set('2026-10-01');
    page.applyRange();
    step();
    expect(page.rangeError()).toBe(true);
    http.expectNone(SUMMARY_URL);

    page.toDraft.set('2026-10-25');
    page.applyRange();
    step();
    const request = expectOne(SUMMARY_URL);
    expect(request.request.params.get('from')).toBe('2026-10-01');
    expect(request.request.params.get('to')).toBe('2026-10-25');
    request.flush(course);
    await settle();
  });

  it('says the conversion from the summary and reads the full policy only when opened', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush(course);
    await settle();
    expect(text()).toContain('admin.aiConsumption.credits.policy.conversionValue');
    http.expectNone(POLICY_URL);

    fixture.componentInstance.policyOpen.set(true);
    step();
    expectOne(POLICY_URL).flush(policy);
    await settle();
    expect(text()).toContain('exact_credits = usd * 100000');
    expect(
      fixture.componentInstance
        .policyItems(fixture.componentInstance.policyData()!)
        .map(item => item.label),
    ).not.toContain('admin.aiConsumption.credits.policy.roundingOf.amounts');
    expect(text()).not.toContain('admin.aiConsumption.credits.policy.roundingOf');
  });

  it('ignores the student of an old link and drops it from the URL', async () => {
    setup({ course: COURSE, student: '33333333-3333-4333-8333-333333333333' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    expectOne(SUMMARY_URL).flush(course);
    http.expectNone(request => request.url.includes('/admin/consumption/credits'));
    await settle();
    fixture.componentInstance.selectCourse(COURSE);
    step();
    expect(fixture.componentInstance.summaryData()?.courseCohortId).toBe(COURSE);
    // No navigation of the page ever puts a student back in the URL.
    const students = navigate.mock.calls.map(
      ([, extras]) => (extras?.queryParams as Record<string, unknown> | undefined)?.['student'],
    );
    expect(students.every(student => student === null || student === undefined)).toBe(true);
  });

  it('reads another course when it is picked', async () => {
    setup({ course: COURSE });
    expectOne(SUMMARY_URL).flush(course);
    await settle();
    const other = '22222222-0000-4000-8000-000000000000';
    fixture.componentInstance.selectCourse(other);
    step();
    expectOne(`/api/llm/courses/${other}/ai-consumption/credits`).flush({
      ...course,
      course_cohort_id: other,
    });
    await settle();
    expect(fixture.componentInstance.summaryData()?.courseCohortId).toBe(other);
  });
});
