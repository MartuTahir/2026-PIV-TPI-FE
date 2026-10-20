import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { AiDomain, ConsumptionFilters, TimeseriesQuery, UsersQuery } from './ai-consumption.models';
import {
  AiConsumptionService,
  IDEMPOTENCY_KEY_HEADER,
  toFilterParams,
} from './ai-consumption.service';

const BASE = '/api/llm/admin/consumption';

describe('AiConsumptionService', () => {
  let service: AiConsumptionService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AiConsumptionService);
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

  describe('toFilterParams', () => {
    it('writes the filters in snake_case and leaves out the empty dates', () => {
      expect(toFilterParams({ includeNonAi: false })).toEqual({ include_non_ai: false });
      expect(toFilterParams({ from: '2026-10-01', to: '2026-10-10', includeNonAi: true })).toEqual({
        include_non_ai: true,
        from: '2026-10-01',
        to: '2026-10-10',
      });
    });
  });

  it('asks for the summary with the filters and reads it in camelCase, amounts kept as text', async () => {
    const filters = signal<ConsumptionFilters | undefined>({
      to: '2026-10-10',
      includeNonAi: false,
    });
    const summary = start(() => service.summaryResource(filters));

    const request = expectGet('/summary');
    expect(request.request.params.get('to')).toBe('2026-10-10');
    expect(request.request.params.get('include_non_ai')).toBe('false');
    request.flush({
      period: { from: '2026-10-01', to: '2026-10-10' },
      include_non_ai: false,
      month: { cost_usd: '5.0000', ceiling_used_pct: '25.00', is_partial: true },
      balance: { funded_usd: '60.0000', consumed_usd: '18.2500', remaining_usd: '41.7500' },
      estimated: true,
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(summary.value()?.month.costUsd).toBe('5.0000');
    expect(summary.value()?.month.isPartial).toBe(true);
    expect(summary.value()?.balance.remainingUsd).toBe('41.7500');
  });

  it('holds the summary request while there are no filters', () => {
    start(() => service.summaryResource(() => undefined));

    controller.expectNone(() => true);
  });

  it('asks for the providers with include_non_ai', () => {
    start(() => service.providersResource(() => true));

    expect(expectGet('/providers').request.params.get('include_non_ai')).toBe('true');
  });

  it('asks for the providers without include_non_ai when omitted', () => {
    start(() => service.providersResource());

    expect(expectGet('/providers').request.params.has('include_non_ai')).toBe(false);
  });

  it('asks for the domain ranking with the filters', () => {
    start(() => service.domainsResource(() => ({ from: '2026-10-01', includeNonAi: false })));

    expect(expectGet('/domains').request.params.get('from')).toBe('2026-10-01');
  });

  it('asks for the detail of the chosen domain only', () => {
    const domain = signal<AiDomain | undefined>(undefined);
    start(() => service.domainDetailResource(domain, () => ({ includeNonAi: false })));
    controller.expectNone(() => true);

    domain.set('personalized_challenge');
    TestBed.inject(ApplicationRef).tick();

    expectGet('/domains/personalized_challenge');
  });

  it('always sends the granularity of the timeseries and the domain only when one is chosen', () => {
    const query = signal<TimeseriesQuery>({ granularity: 'week', includeNonAi: false });
    start(() => service.timeseriesResource(query));

    const all = expectGet('/timeseries');
    expect(all.request.params.get('granularity')).toBe('week');
    expect(all.request.params.has('domain')).toBe(false);
    all.flush({ points: [] });

    query.set({ granularity: 'day', domain: 'rag', includeNonAi: false });
    TestBed.inject(ApplicationRef).tick();

    const one = expectGet('/timeseries');
    expect(one.request.params.get('granularity')).toBe('day');
    expect(one.request.params.get('domain')).toBe('rag');
  });

  it('asks for the users with the role, the page and no date range', () => {
    const query: UsersQuery = {
      role: 'STUDENT',
      courseCohortId: 'c-1',
      includeNonAi: false,
      page: 2,
      size: 20,
    };
    start(() => service.usersResource(() => query));

    const params = expectGet('/users').request.params;
    expect(params.get('role')).toBe('STUDENT');
    expect(params.get('course_cohort_id')).toBe('c-1');
    expect(params.get('page')).toBe('2');
    expect(params.get('size')).toBe('20');
    expect(params.has('from')).toBe(false);
    expect(params.has('to')).toBe(false);
  });

  it('caps the users page size at 100', () => {
    start(() =>
      service.usersResource(() => ({ role: 'PROFESSOR', includeNonAi: false, page: 0, size: 500 })),
    );

    const params = expectGet('/users').request.params;
    expect(params.get('size')).toBe('100');
    expect(params.has('course_cohort_id')).toBe(false);
  });

  it('declares the funds of a provider with its key, the amount as text and the idempotency key', async () => {
    const result = firstValueFrom(
      service.updateProviderFunds('groq', { amountUsd: '20.0000', reason: 'Recarga' }, 'key-1'),
    );

    const request = controller.expectOne(`${BASE}/providers/groq/funds`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get(IDEMPOTENCY_KEY_HEADER)).toBe('key-1');
    expect(request.request.body).toEqual({ amount_usd: '20.0000', reason: 'Recarga' });
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ provider_key: 'groq', funded_usd: '20.0000' });

    expect((await result).fundedUsd).toBe('20.0000');
  });

  it('sets the total of a course with the amount as text', async () => {
    const result = firstValueFrom(
      service.setCourseBudget('c-1', { totalUsd: '50.0000', reason: 'Cuatrimestre' }),
    );

    const request = controller.expectOne('/api/llm/admin/courses/c-1/ai-budget');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ total_usd: '50.0000', reason: 'Cuatrimestre' });
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ total_usd: '50.0000', version: 3 });

    expect((await result).version).toBe(3);
  });
});
