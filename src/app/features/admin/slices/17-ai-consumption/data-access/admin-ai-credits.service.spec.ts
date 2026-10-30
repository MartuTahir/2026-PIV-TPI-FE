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

import course from '../testing/credits/course-summary.json';
import policy from '../testing/credits/admin-policy.json';
import { AdminCourseCreditQuery } from './admin-ai-credit.models';
import { AdminAiCreditsService, rangeParams } from './admin-ai-credits.service';

const COURSE = course.course_cohort_id;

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

  function expectGet(url: string): TestRequest {
    const request = controller.expectOne(candidate => candidate.url === url);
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
    controller.expectNone('/api/llm/admin/consumption/credit-policy');

    enabled.set(true);
    TestBed.inject(ApplicationRef).tick();
    const request = expectGet('/api/llm/admin/consumption/credit-policy');
    expect(request.request.params.keys()).toEqual([]);
    request.flush(policy);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()).toMatchObject({ factor: '100000', exactScale: 3, editable: false });
  });

  it('reads the course summary by course, with no student, and keeps every amount as text', async () => {
    const query = signal<AdminCourseCreditQuery | undefined>(undefined);
    const resource = start(() => service.courseSummaryResource(query));
    controller.expectNone(() => true);

    query.set({ courseCohortId: COURSE, from: '2026-10-01', to: '2026-10-23' });
    TestBed.inject(ApplicationRef).tick();
    const request = expectGet(`/api/llm/courses/${COURSE}/ai-consumption/credits`);
    expect(paramsOf(request)).toEqual({ from: '2026-10-01', to: '2026-10-23' });
    request.flush(course);
    await TestBed.inject(ApplicationRef).whenStable();

    const value = resource.value();
    expect(value?.financial.studentAccounts).toBe(1);
    expect(value?.financial.balance.available).toEqual({
      usd: '0.42000000',
      credits: '42000',
      exactCredits: '42000.000',
    });
    expect(value?.physical.totals.costs.costUsd).toBeNull();
    expect(value?.physical.domains.map(group => group.key)).toContain('tutor');
  });

  it('reads the course summary without dates when there is no period', () => {
    start(() => service.courseSummaryResource(() => ({ courseCohortId: COURSE })));
    const request = expectGet(`/api/llm/courses/${COURSE}/ai-consumption/credits`);
    expect(request.request.params.keys()).toEqual([]);
    request.flush(course);
  });
});
