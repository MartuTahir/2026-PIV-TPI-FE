import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import type { CourseAiQuery } from './course-ai-consumption.models';
import { CourseAiConsumptionService } from './course-ai-consumption.service';

const BASE = '/api/llm/courses/cohort-1';
const QUERY: CourseAiQuery = {
  cohortId: 'cohort-1',
  from: '2026-10-01',
  to: '2026-10-22',
  includeNonAi: true,
};

describe('CourseAiConsumptionService', () => {
  let service: CourseAiConsumptionService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CourseAiConsumptionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function start<T>(create: () => T): T {
    const resource = TestBed.runInInjectionContext(create);
    TestBed.inject(ApplicationRef).tick();
    return resource;
  }

  it('loads the cohort summary and preserves exact decimal strings', async () => {
    const resource = start(() => service.summaryResource(() => QUERY));
    const request = http.expectOne(req => req.url === `${BASE}/ai-consumption`);
    expect(request.request.params.get('from')).toBe(QUERY.from);
    expect(request.request.params.get('to')).toBe(QUERY.to);
    expect(request.request.params.get('include_non_ai')).toBe('true');
    expect(request.request.params.has('granularity')).toBe(false);
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      course_cohort_id: 'cohort-1',
      calls: 2,
      cost_usd: '0.0001',
      tokens_in: 20,
      tokens_out: 5,
      estimated: true,
      providers: [],
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.costUsd).toBe('0.0001');
    expect(resource.value()?.tokensIn).toBe(20);
    expect(resource.value()?.courseCohortId).toBe('cohort-1');
  });

  it('queries domain aggregates with the cohort filters', () => {
    start(() => service.domainsResource(() => QUERY));
    const request = http.expectOne(req => req.url === `${BASE}/ai-consumption/domains`);
    expect(request.request.params.get('from')).toBe(QUERY.from);
    expect(request.request.params.get('include_non_ai')).toBe('true');
    request.flush({ items: [] });
  });

  it('does not fetch any endpoint without an authorized cohort context', () => {
    start(() => service.summaryResource(() => undefined));
    start(() => service.domainsResource(() => undefined));
    start(() => service.budgetResource(() => undefined));
    start(() => service.studentsResource(() => undefined));
    http.expectNone(() => true);
  });

  it('reacts to cohort changes without using global admin endpoints', async () => {
    const query = signal(QUERY);
    const resource = start(() => service.summaryResource(query));
    http.expectOne(req => req.url === `${BASE}/ai-consumption`).flush({ calls: 1 });
    await TestBed.inject(ApplicationRef).whenStable();
    query.set({ ...QUERY, cohortId: 'cohort-2' });
    TestBed.inject(ApplicationRef).tick();
    http
      .expectOne(req => req.url === '/api/llm/courses/cohort-2/ai-consumption')
      .flush({ calls: 9 });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.calls).toBe(9);
  });

  it('loads lifetime budgets independently of analytics dates', () => {
    start(() => service.budgetResource(() => 'cohort-1'));
    start(() => service.studentsResource(() => 'cohort-1'));
    const budget = http.expectOne(`${BASE}/ai-budget`);
    expect(budget.request.params.keys()).toEqual([]);
    budget.flush({ total_usd: '10.0000' });
    http.expectOne(`${BASE}/ai-budget/students`).flush({ items: [] });
  });

  it('sends absolute single allocations with the caller UUID and no identity headers', async () => {
    const key = crypto.randomUUID();
    const result = firstValueFrom(service.assign('cohort-1', 'student-1', '10.0000', key));
    const request = http.expectOne(`${BASE}/ai-budget/students/student-1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ allocated_usd: '10.0000' });
    expect(request.request.headers.get('Idempotency-Key')).toBe(key);
    expect(request.request.headers.has('X-User-Roles')).toBe(false);
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({});
    await result;
  });

  it('sends an atomic bulk allocation using snake_case body and the supplied key', async () => {
    const result = firstValueFrom(
      service.assignBulk('cohort-1', ['s1', 's2'], '0.0000', 'retry-key'),
    );
    const request = http.expectOne(`${BASE}/ai-budget/students/bulk`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ student_ids: ['s1', 's2'], allocated_usd: '0.0000' });
    expect(request.request.headers.get('Idempotency-Key')).toBe('retry-key');
    request.flush({});
    await result;
  });

  it.each([403, 503])('preserves HTTP %s instead of returning an empty summary', async status => {
    const resource = start(() => service.summaryResource(() => QUERY));
    http
      .expectOne(req => req.url === `${BASE}/ai-consumption`)
      .flush({}, { status, statusText: 'Error' });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.error()).toBeInstanceOf(HttpErrorResponse);
    expect((resource.error() as HttpErrorResponse).status).toBe(status);
    expect(resource.hasValue()).toBe(false);
  });

  it('loads every Courses page before exposing the full roster', async () => {
    const roster = start(() => service.studentsRosterResource(() => 'cohort-1'));
    const first = http.expectOne(
      req => req.url === '/api/course/course-cohorts/cohort-1/participants',
    );
    expect(first.request.params.get('role')).toBe('STUDENT');
    expect(first.request.params.get('size')).toBe('100');
    first.flush({
      content: [{ user_id: 's1' }],
      page: 0,
      size: 1,
      total_pages: 2,
      total_elements: 2,
    });
    await Promise.resolve();
    const second = http.expectOne(
      req => req.url === '/api/course/course-cohorts/cohort-1/participants',
    );
    expect(second.request.params.get('page')).toBe('1');
    second.flush({
      content: [{ user_id: 's2' }],
      page: 1,
      size: 1,
      total_pages: 2,
      total_elements: 2,
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(roster.value()?.content.map(student => student.userId)).toEqual(['s1', 's2']);
  });

  it('does not load a roster when the cohort is unavailable', () => {
    start(() => service.studentsRosterResource(() => undefined));
    http.expectNone(() => true);
  });

  it('reports an incomplete roster rather than treating one page as everyone', async () => {
    const roster = start(() => service.studentsRosterResource(() => 'cohort-1'));
    http
      .expectOne(req => req.url === '/api/course/course-cohorts/cohort-1/participants')
      .flush({
        content: [{ user_id: 's1' }],
        page: 0,
        size: 100,
        total_pages: 1,
        total_elements: 2,
      });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(roster.error()).toBeTruthy();
    expect(roster.hasValue()).toBe(false);
  });

  it('keeps a complete roster that includes pending invitations without an account', async () => {
    const roster = start(() => service.studentsRosterResource(() => 'cohort-1'));
    http
      .expectOne(req => req.url === '/api/course/course-cohorts/cohort-1/participants')
      .flush({
        content: [{ user_id: 's1' }, { user_id: null }, { user_id: null }],
        page: 0,
        size: 100,
        total_pages: 1,
        total_elements: 3,
      });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(roster.error()).toBeUndefined();
    expect(roster.value()?.content.map(student => student.userId)).toEqual(['s1']);
  });

  it('sends true top-ups with an amount, reason and stable caller key', async () => {
    const response = firstValueFrom(
      service.topUp('cohort-1', 's1', '2.0000', 'Teacher adjustment', 'same-key'),
    );
    const request = http.expectOne(`${BASE}/ai-budget/students/s1/top-ups`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ amount_usd: '2.0000', reason: 'Teacher adjustment' });
    expect(request.request.headers.get('Idempotency-Key')).toBe('same-key');
    request.flush({ delta_usd: '2.00000000', allocated_usd: '7.0000' });
    await response;
  });

  it('bounds top-up concurrency and returns explicit per-student outcomes', async () => {
    const commands = ['s1', 's2', 's3', 's4'].map(studentId => ({
      studentId,
      key: `key-${studentId}`,
    }));
    const response = firstValueFrom(
      service.topUpAll('cohort-1', commands, '1.0000', 'Teacher adjustment'),
    );
    const started = http.match(req => req.url.endsWith('/top-ups'));
    expect(started).toHaveLength(3);
    started[0].flush({});
    const fourth = http.expectOne(`${BASE}/ai-budget/students/s4/top-ups`);
    started[1].flush({}, { status: 503, statusText: 'Unavailable' });
    started[2].flush({});
    fourth.flush({});
    const outcomes = await response;
    expect(outcomes).toHaveLength(4);
    expect(outcomes).toEqual(
      expect.arrayContaining([
        { studentId: 's1', success: true },
        { studentId: 's2', success: false, status: 503 },
        { studentId: 's3', success: true },
        { studentId: 's4', success: true },
      ]),
    );
  });

  it('makes no requests for an already-completed empty top-up batch', async () => {
    expect(
      await firstValueFrom(service.topUpAll('cohort-1', [], '1.0000', 'Teacher adjustment')),
    ).toEqual([]);
    http.expectNone(() => true);
  });
});
