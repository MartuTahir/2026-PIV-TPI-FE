import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import calls from '../testing/credits/admin-calls.json';
import history from '../testing/credits/admin-history.json';
import policy from '../testing/credits/admin-policy.json';
import summary from '../testing/credits/admin-summary.json';
import {
  AdminCreditCallsQuery,
  AdminCreditHistoryQuery,
  AdminCreditSummaryQuery,
} from './admin-ai-credit.models';
import { AdminAiCreditsService, WithCursor, rangeParams } from './admin-ai-credits.service';

const BASE = '/api/llm/admin/consumption';
const ACCOUNT = { courseCohortId: summary.course_cohort_id, studentId: summary.student_id };

describe('AdminAiCreditsService', () => {
  let service: AdminAiCreditsService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AdminAiCreditsService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  /** Creates a resource in an injection context and lets it send its request. */
  function start<T>(create: () => T): T {
    const resource = TestBed.runInInjectionContext(create);
    TestBed.inject(ApplicationRef).tick();
    return resource;
  }

  function expectGet(path: string): TestRequest {
    const request = controller.expectOne(candidate => candidate.url === `${BASE}${path}`);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    return request;
  }

  /** Every parameter of a request, to prove nothing outside the contract is sent. */
  function paramsOf(request: TestRequest): Record<string, string | null> {
    const params = request.request.params;
    return Object.fromEntries(params.keys().map(key => [key, params.get(key)]));
  }

  describe('rangeParams', () => {
    it('sends the period only with both days, never half of it nor an empty string', () => {
      expect(rangeParams({ from: '2026-10-01', to: '2026-10-25' })).toEqual({
        from: '2026-10-01',
        to: '2026-10-25',
      });
      expect(rangeParams({ from: '2026-10-01' })).toEqual({});
      expect(rangeParams({ to: '2026-10-25' })).toEqual({});
      expect(rangeParams({ from: '', to: '' })).toEqual({});
      expect(rangeParams({})).toEqual({});
    });
  });

  it('reads the policy without parameters, only when asked, and keeps the factor as text', async () => {
    const enabled = signal(false);
    const resource = start(() => service.policyResource(enabled));
    controller.expectNone(`${BASE}/credit-policy`);

    enabled.set(true);
    TestBed.inject(ApplicationRef).tick();
    const request = expectGet('/credit-policy');
    expect(request.request.params.keys()).toEqual([]);
    request.flush(policy);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()).toMatchObject({
      factor: '100000',
      exactScale: 3,
      sourceUnit: 'USD',
      targetUnit: 'CREDITS',
      editable: false,
      effectiveFrom: null,
    });
  });

  it('reads one account with its course and student and keeps every amount as text', async () => {
    const query = signal<AdminCreditSummaryQuery | undefined>(undefined);
    const resource = start(() => service.summaryResource(query));
    controller.expectNone(`${BASE}/credits`);

    query.set({ ...ACCOUNT, from: '2026-10-01', to: '2026-10-23' });
    TestBed.inject(ApplicationRef).tick();
    const request = expectGet('/credits');
    expect(paramsOf(request)).toEqual({
      course_cohort_id: ACCOUNT.courseCohortId,
      student_id: ACCOUNT.studentId,
      from: '2026-10-01',
      to: '2026-10-23',
    });
    request.flush(summary);
    await TestBed.inject(ApplicationRef).whenStable();

    const value = resource.value();
    expect(value?.balance.available).toEqual({
      usd: '0.42000000',
      credits: '42000',
      exactCredits: '42000.000',
    });
    expect(value?.physicalUsage.tokensOut).toBeNull();
    expect(value?.availability.status).toBe('CHECK_ON_REQUEST');
  });

  it('reads the account without dates when there is no period', () => {
    start(() => service.summaryResource(() => ACCOUNT));
    const request = expectGet('/credits');
    expect(paramsOf(request)).toEqual({
      course_cohort_id: ACCOUNT.courseCohortId,
      student_id: ACCOUNT.studentId,
    });
    request.flush(summary);
  });

  it('reads one history page with its view, limit and opaque cursor, sent unchanged', async () => {
    const query = signal<WithCursor<AdminCreditHistoryQuery> | undefined>({
      ...ACCOUNT,
      view: 'EVENTS',
      attemptId: '44444444-4444-4444-8444-444444444444',
      cursor: 'opaque/+=',
    });
    const resource = start(() => service.historyResource(query));

    const request = expectGet('/credits/history');
    expect(paramsOf(request)).toEqual({
      course_cohort_id: ACCOUNT.courseCohortId,
      student_id: ACCOUNT.studentId,
      view: 'EVENTS',
      limit: '20',
      attempt_id: '44444444-4444-4444-8444-444444444444',
      cursor: 'opaque/+=',
    });
    request.flush(history);
    await TestBed.inject(ApplicationRef).whenStable();

    const first = resource.value()?.items[0];
    expect(first?.id).toBe('entry:33333333-3333-4333-8333-333333333333');
    expect(first?.postedDelta?.exactCredits).toBe('1000.000');
    expect(first?.origin.relatedOperationId).toBe('77777777-7777-4777-8777-777777777777');
  });

  it('asks the history without dates, so the service reads the whole reconstructible history', () => {
    start(() => service.historyResource(() => ({ ...ACCOUNT, view: 'MOVEMENTS' })));
    const request = expectGet('/credits/history');
    expect(request.request.params.has('from')).toBe(false);
    expect(request.request.params.has('to')).toBe(false);
    expect(request.request.params.has('cursor')).toBe(false);
    request.flush(history);
  });

  it('reads the attempts of the account by course and financial student, never by attributed user', async () => {
    const query = signal<WithCursor<AdminCreditCallsQuery> | undefined>({
      courseCohortId: ACCOUNT.courseCohortId,
      financialStudentId: ACCOUNT.studentId,
      from: '2026-10-01',
      to: '2026-10-25',
    });
    const resource = start(() => service.callsResource(query));

    const request = expectGet('/calls');
    expect(paramsOf(request)).toEqual({
      limit: '20',
      from: '2026-10-01',
      to: '2026-10-25',
      course_cohort_id: ACCOUNT.courseCohortId,
      financial_student_id: ACCOUNT.studentId,
    });
    request.flush(calls);
    await TestBed.inject(ApplicationRef).whenStable();

    const [known, unknown] = resource.value()?.items ?? [];
    expect(known.financialLink.postedStudentCharge?.credits).toBe('2000');
    expect(known.appliedPrice?.verificationStatus).toBe('NOT_RECORDED');
    expect(unknown.usage.inputTokens).toBeNull();
    expect(unknown.physicalCost.usd).toBeNull();
    expect(unknown.appliedPrice).toBeNull();
  });

  it('sends every optional filter of the attempts under its contract name', () => {
    start(() =>
      service.callsResource(() => ({
        attributedUserId: 'u',
        domain: 'tutor',
        provider: 'p',
        model: 'm',
        deploymentId: 'd',
        attemptId: 'a',
        operationId: 'o',
        cursor: 'c',
      })),
    );
    const request = expectGet('/calls');
    expect(paramsOf(request)).toEqual({
      limit: '20',
      attributed_user_id: 'u',
      domain: 'tutor',
      provider: 'p',
      model: 'm',
      deployment_id: 'd',
      attempt_id: 'a',
      operation_id: 'o',
      cursor: 'c',
    });
    request.flush(calls);
  });
});
