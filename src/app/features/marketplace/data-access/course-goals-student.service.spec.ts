import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { GoalContributionResponse } from './course-goals-student.models';
import { CourseGoalsStudentService } from './course-goals-student.service';

describe('CourseGoalsStudentService', () => {
  let service: CourseGoalsStudentService;
  let http: HttpTestingController;

  const COURSE_ID = 'COURSE_PROG4_2026';
  const BASE_URL = `/api/market/courses/${COURSE_ID}/goals`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CourseGoalsStudentService,
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(CourseGoalsStudentService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('asks for one full page of goals, without a status filter', async () => {
    const resource = TestBed.runInInjectionContext(() => service.list(() => COURSE_ID));

    TestBed.tick();

    const req = http.expectOne(`${BASE_URL}?page=0&size=100`);
    expect(req.request.method).toBe('GET');
    req.flush({
      content: [
        {
          goal_id: 1,
          title: 'Meta Alumno',
          status: 'OPEN',
          benefit_type: 'ITEM',
          contribution_mode: 'FREE',
          target_amount: 1000,
          confirmed_amount: 400,
          progress_percent: 40,
          contributors_count: 8,
          closes_at: '2026-11-20T23:59:59',
          remaining_seconds: 7200,
        },
      ],
      page: {
        size: 20,
        number: 0,
        total_elements: 1,
        total_pages: 1,
      },
    });

    await TestBed.inject(ApplicationRef).whenStable();

    const value = resource.value();
    expect(value?.content).toHaveLength(1);
    expect(value?.content[0].goalId).toBe(1);
    expect(value?.content[0].title).toBe('Meta Alumno');
    expect(value?.content[0].status).toBe('OPEN');
    expect(value?.content[0].progressPercent).toBe(40);
  });

  it('queries student goal detail via httpResource including own contribution and excluding roster', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.get(
        () => COURSE_ID,
        () => 42,
      ),
    );

    TestBed.tick();

    const req = http.expectOne(`${BASE_URL}/42`);
    expect(req.request.method).toBe('GET');
    req.flush({
      goal_id: 42,
      title: 'Meta Proyector',
      description: 'Equipar el aula',
      status: 'OPEN',
      benefit_type: 'EXTERNAL',
      external_benefit: {
        title: 'Clase magistral',
        description: 'Invitado especial',
      },
      contribution_mode: 'FREE',
      min_contribution: 50,
      max_per_student: 300,
      on_failure: 'REFUND',
      target_amount: 1500,
      confirmed_amount: 600,
      progress_percent: 40,
      contributors_count: 5,
      closes_at: '2026-12-15T18:00:00',
      remaining_seconds: 36000,
      my_contribution: {
        confirmed_amount: 100,
        pending_amount: 0,
        status: 'HELD',
        remaining_allowance: 200,
      },
    });

    await TestBed.inject(ApplicationRef).whenStable();

    const value = resource.value();
    expect(value?.goalId).toBe(42);
    expect(value?.myContribution.confirmedAmount).toBe(100);
    expect(value?.myContribution.remainingAllowance).toBe(200);
    expect(value?.myContribution.status).toBe('HELD');
    // D16: the student detail never asks for the contributors roster.
    http.expectNone(`${BASE_URL}/42/contributors`);
  });

  it('does not query while the course id is unknown', () => {
    TestBed.runInInjectionContext(() => service.list(() => undefined));
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('posts a contribution with its idempotency key and reads the real amount', () => {
    let result: GoalContributionResponse | undefined;
    service
      .contribute(COURSE_ID, 42, { amount: 200, idempotencyKey: 'key-1' })
      .subscribe(response => (result = response));

    const req = http.expectOne(`${BASE_URL}/42/contributions`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ amount: 200, idempotency_key: 'key-1' });
    req.flush(
      {
        contribution_id: 7,
        requested_amount: 200,
        effective_amount: 120,
        status: 'HOLD_REQUESTED',
        my_total_amount: 120,
        goal_confirmed_amount: 880,
        goal_target_amount: 1000,
      },
      { status: 202, statusText: 'Accepted' },
    );

    expect(result?.effectiveAmount).toBe(120);
    expect(result?.myTotalAmount).toBe(120);
  });
});
