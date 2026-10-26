import { afterEach, describe, expect, it, vi } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { CourseAiConsumptionService } from '../../../../../courses/data-access/course-ai-consumption.service';

import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import calls from '../../testing/credits/admin-calls.json';
import history from '../../testing/credits/admin-history.json';
import policy from '../../testing/credits/admin-policy.json';
import summary from '../../testing/credits/admin-summary.json';
import { creditUsdText } from '../../data-access/admin-ai-credit-format';
import { AiCreditsAccountPageComponent } from './ai-credits-account-page.component';

const COURSE = summary.course_cohort_id;
const STUDENT = summary.student_id;
const BASE = '/api/llm/admin/consumption';

describe('AiCreditsAccountPageComponent', () => {
  let fixture: ComponentFixture<AiCreditsAccountPageComponent>;
  let http: HttpTestingController;

  function setup(
    query: Record<string, string> = {},
    roster: Record<string, unknown> = {
      students: [{ id: 'p1', userId: STUDENT, fullName: 'Ana Pérez', email: 'a@x' }],
      expectedCount: 1,
      pendingPages: 0,
      failedPages: [],
      complete: true,
    },
  ): void {
    TestBed.configureTestingModule({
      imports: [AiCreditsAccountPageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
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
        {
          provide: CourseAiConsumptionService,
          useValue: {
            studentsRosterResource: (): object => ({
              value: signal(roster),
              hasValue: (): boolean => true,
              error: (): unknown => undefined,
              isLoading: (): boolean => false,
            }),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AiCreditsAccountPageComponent);
    fixture.detectChanges();
    tick();
  }

  afterEach(() => http.verify({ ignoreCancelled: true }));

  function tick(): void {
    TestBed.inject(ApplicationRef).tick();
  }

  /** Renders and lets the resources send their requests, without waiting for the answers. */
  function step(): void {
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    tick();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function llmRequests(path: string): TestRequest[] {
    return http.match(request => request.url === `${BASE}${path}`);
  }

  function expectOne(path: string): TestRequest {
    return http.expectOne(request => request.url === `${BASE}${path}`);
  }

  it('asks for nothing until the course and the student are picked', () => {
    setup({ course: COURSE });
    expect(text()).toContain('admin.aiConsumption.credits.account.emptyTitle');
    expect(llmRequests('/credits')).toHaveLength(0);
    expect(llmRequests('/credits/history')).toHaveLength(0);
    expect(llmRequests('/credit-policy')).toHaveLength(0);
  });

  it('reads the summary and only the movements, and shows the amounts as the service sent them', async () => {
    setup({ course: COURSE, student: STUDENT });

    const summaryRequest = expectOne('/credits');
    expect(summaryRequest.request.params.get('course_cohort_id')).toBe(COURSE);
    expect(summaryRequest.request.params.get('student_id')).toBe(STUDENT);
    expect(summaryRequest.request.params.has('from')).toBe(false);
    summaryRequest.flush(summary);

    const historyRequest = expectOne('/credits/history');
    expect(historyRequest.request.params.get('view')).toBe('MOVEMENTS');
    historyRequest.flush(history);
    await settle();

    expect(llmRequests('/calls')).toHaveLength(0);
    expect(llmRequests('/credit-policy')).toHaveLength(0);
    // Credits keep their digits, USD keeps every decimal: nothing is recomputed.
    expect(text()).toContain('42.000');
    expect(creditUsdText(summary.balance.available.usd, 'es-AR', '')).toBe('US$ 0,42');
    expect(text()).toContain('admin.aiConsumption.credits.labels.kinds.ADJUSTMENT');
    expect(text()).not.toContain('admin.aiConsumption.credits.summary.discrepancyTitle');
  });

  it('keeps the movements when switching tabs and reads each view only once', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush(history);
    await settle();

    fixture.componentInstance.selectMainView('RESERVATIONS');
    step();
    const reservations = expectOne('/credits/history');
    expect(reservations.request.params.get('view')).toBe('RESERVATIONS');
    reservations.flush({ ...history, view: 'RESERVATIONS', items: [] });
    await settle();
    expect(text()).toContain('admin.aiConsumption.credits.history.emptyTitle');

    fixture.componentInstance.selectMainView('MOVEMENTS');
    await settle();
    expect(llmRequests('/credits/history')).toHaveLength(0);
    expect(text()).toContain('admin.aiConsumption.credits.labels.kinds.CONSUMPTION');
  });

  it('reads events and attempts only when the technical detail is opened, by course and financial student', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush(history);
    await settle();

    fixture.componentInstance.technicalOpen.set(true);
    step();
    const events = expectOne('/credits/history');
    expect(events.request.params.get('view')).toBe('EVENTS');
    events.flush({ ...history, view: 'EVENTS' });
    await settle();

    fixture.componentInstance.selectTechnicalView('CALLS');
    step();
    const callsRequest = expectOne('/calls');
    expect(callsRequest.request.params.get('course_cohort_id')).toBe(COURSE);
    expect(callsRequest.request.params.get('financial_student_id')).toBe(STUDENT);
    expect(callsRequest.request.params.has('attributed_user_id')).toBe(false);
    callsRequest.flush(calls);
    await settle();
    expect(text()).toContain('admin.aiConsumption.credits.calls.link.LINKED');
    expect(text()).toContain('admin.aiConsumption.credits.calls.link.UNLINKED');
  });

  it('opens the attempts of a history row filtered by its attempt', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush(history);
    await settle();

    fixture.componentInstance.showAttemptCalls('44444444-4444-4444-8444-444444444444');
    step();
    const callsRequest = expectOne('/calls');
    expect(callsRequest.request.params.get('attempt_id')).toBe(
      '44444444-4444-4444-8444-444444444444',
    );
    expect(callsRequest.request.params.get('financial_student_id')).toBe(STUDENT);
    callsRequest.flush(calls);
    await settle();
  });

  it.each([401, 403])('shows no account data after a %i', async status => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush({ status }, { status, statusText: 'Denied' });
    expectOne('/credits/history').flush({ status }, { status, statusText: 'Denied' });
    await settle();
    expect(fixture.componentInstance.summaryData()).toBeUndefined();
    expect(text()).toContain('admin.aiConsumption.state.deniedTitle');
    expect(text()).not.toContain('42.000');
  });

  it('warns about a required amount that came as null and never shows it as zero', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush({ ...summary, balance: { ...summary.balance, available: null } });
    expectOne('/credits/history').flush(history);
    await settle();
    expect(fixture.componentInstance.discrepancies()).toEqual(['balance.available']);
    expect(text()).toContain('admin.aiConsumption.credits.summary.discrepancyTitle');
    expect(text()).toContain('admin.aiConsumption.credits.amount.unknown');
  });

  it('rejects half a period and sends a valid one to every read', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush(history);
    await settle();

    const page = fixture.componentInstance;
    page.fromDraft.set('2026-10-01');
    page.applyRange();
    await settle();
    expect(page.rangeError()).toBe(true);
    expect(llmRequests('/credits')).toHaveLength(0);

    page.toDraft.set('2026-10-25');
    page.applyRange();
    step();
    expect(page.rangeError()).toBe(false);
    const summaryRequest = expectOne('/credits');
    expect(summaryRequest.request.params.get('from')).toBe('2026-10-01');
    expect(summaryRequest.request.params.get('to')).toBe('2026-10-25');
    summaryRequest.flush(summary);
    const historyRequest = expectOne('/credits/history');
    expect(historyRequest.request.params.get('from')).toBe('2026-10-01');
    historyRequest.flush(history);
    await settle();
  });

  it('reads the policy only when its section is opened', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush(history);
    await settle();
    expect(llmRequests('/credit-policy')).toHaveLength(0);

    fixture.componentInstance.policyOpen.set(true);
    step();
    expectOne('/credit-policy').flush(policy);
    await settle();
    expect(text()).toContain('exact_credits = usd * 100000');
  });

  it('keeps every decimal of a small amount and never reads a positive one as zero', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush({
      ...summary,
      balance: {
        ...summary.balance,
        consumed: { usd: '0.00002000', credits: '2', exact_credits: '2.000' },
        reserved: { usd: '0.00000100', credits: '0', exact_credits: '0.100' },
      },
    });
    expectOne('/credits/history').flush(history);
    await settle();
    // The USD and the exact credits go in the hint of each amount, every decimal as sent.
    expect(creditUsdText('0.00002000', 'es-AR', '')).toBe('US$ 0,00002');
    expect(creditUsdText('0.00000100', 'es-AR', '')).toBe('US$ 0,000001');
    expect(text()).toContain('admin.aiConsumption.credits.amount.exact');
    expect(text()).not.toContain('aiCredits.');
  });

  it('keeps nonzero amounts in sight even when the account is not initialized', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush({
      ...summary,
      availability: { ...summary.availability, initialization_status: 'UNINITIALIZED' },
    });
    expectOne('/credits/history').flush(history);
    await settle();
    expect(fixture.componentInstance.uninitialized()).toBe(true);
    expect(fixture.componentInstance.foldAmounts()).toBe(false);
    expect(text()).toContain('42.000');
  });

  it('has no refresh button, and retrying the summary reads only the summary', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush({ status: 503 }, { status: 503, statusText: 'Unavailable' });
    expectOne('/credits/history').flush(history);
    await settle();
    expect(text()).not.toContain('admin.aiConsumption.credits.refresh');

    fixture.componentInstance.reloadSummary();
    step();
    expectOne('/credits').flush(summary);
    expect(llmRequests('/credits/history')).toHaveLength(0);
    await settle();
    expect(text()).toContain('42.000');
  });

  it('folds the amounts of an account that never received credits and says why', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush({
      ...summary,
      balance: Object.fromEntries(
        Object.keys(summary.balance).map(key => [
          key,
          { usd: '0.00000000', credits: '0', exact_credits: '0.000' },
        ]),
      ),
      availability: {
        ...summary.availability,
        budget_mode: 'OFF',
        initialization_status: 'UNINITIALIZED',
        status: 'NOT_ENFORCED',
      },
    });
    expectOne('/credits/history').flush({ ...history, items: [] });
    await settle();
    expect(fixture.componentInstance.uninitialized()).toBe(true);
    expect(fixture.componentInstance.foldAmounts()).toBe(true);
    expect(text()).toContain('admin.aiConsumption.credits.summary.uninitializedTitle');
    expect(text()).toContain('admin.aiConsumption.credits.availability.status.NOT_ENFORCED');
    expect(text()).toContain('admin.aiConsumption.credits.availability.mode.OFF');
    expect(text()).not.toContain('aiCredits.');
  });

  it('shows the availability for the admin, with the budget mode, for an initialized account', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush(history);
    await settle();
    expect(fixture.componentInstance.uninitialized()).toBe(false);
    expect(text()).toContain('admin.aiConsumption.credits.availability.status.CHECK_ON_REQUEST');
    expect(text()).toContain('admin.aiConsumption.credits.availability.mode.ENFORCE');
    expect(text()).not.toContain('admin.aiConsumption.credits.summary.uninitializedTitle');
  });

  it('says when the course has no student with an account and how many invitations are left out', () => {
    setup(
      { course: COURSE },
      {
        students: [],
        expectedCount: 3,
        pendingInvitations: 3,
        pendingPages: 0,
        failedPages: [],
        complete: true,
      },
    );
    const page = fixture.componentInstance;
    expect(page.rosterEmpty()).toBe(true);
    expect(page.studentDisabledHint()).toBe(
      'admin.aiConsumption.credits.account.noStudentsWithAccount',
    );
    expect(page.studentHint()).toContain('admin.aiConsumption.credits.account.pendingInvitations');
  });

  it('warns when some roster pages could not be read', () => {
    setup(
      { course: COURSE },
      {
        students: [{ id: 'p1', userId: STUDENT, fullName: 'Ana Pérez', email: 'a@x' }],
        expectedCount: 2,
        pendingPages: 0,
        failedPages: [1],
        complete: false,
      },
    );
    expect(fixture.componentInstance.rosterEmpty()).toBe(false);
    expect(fixture.componentInstance.studentHint()).toContain(
      'admin.aiConsumption.credits.account.studentsIncomplete',
    );
  });

  it('closes an open detail when a later read is denied', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush(history);
    await settle();
    const page = fixture.componentInstance;
    page.detail.set({ kind: 'movement', item: page.mainList().items()[0] });
    await settle();
    expect(page.detail()).not.toBeNull();

    page.selectMainView('RESERVATIONS');
    step();
    expectOne('/credits/history').flush({ status: 403 }, { status: 403, statusText: 'Denied' });
    await settle();
    expect(page.accessDenied()).toBe(true);
    expect(page.detail()).toBeNull();
    expect(text()).not.toContain('admin.aiConsumption.credits.detail.subtitle');
  });

  it('offers a retry from the first page after a stale cursor on an empty page', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush({ ...history, items: [], next_cursor: 'stale' });
    await settle();
    const list = fixture.componentInstance.mainList();
    list.more();
    step();
    expectOne('/credits/history').flush({ status: 422 }, { status: 422, statusText: 'Invalid' });
    await settle();
    expect(text()).toContain('admin.aiConsumption.credits.list.retry');

    list.retry();
    step();
    const again = expectOne('/credits/history');
    expect(again.request.params.has('cursor')).toBe(false);
    again.flush(history);
    await settle();
    expect(list.items()).toHaveLength(history.items.length);
  });

  it('drops the student and the lists when another course is picked', async () => {
    setup({ course: COURSE, student: STUDENT });
    expectOne('/credits').flush(summary);
    expectOne('/credits/history').flush(history);
    await settle();

    fixture.componentInstance.selectCourse('11111111-0000-4000-8000-000000000000');
    await settle();
    expect(fixture.componentInstance.account()).toBeUndefined();
    expect(text()).toContain('admin.aiConsumption.credits.account.emptyTitle');
    expect(llmRequests('/credits')).toHaveLength(0);
  });
});
