import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { expect } from 'vitest';

import { ApiError } from '../../../../../core/models/problem-details.model';
import { failureStatus, policyProblem } from './calibration-governance.models';
import { CalibrationGovernanceService } from './calibration-governance.service';

const COURSE = '11111111-2222-4333-8444-555555555555';

describe('policyProblem', () => {
  it('accepts a valid interval and asks a reason only to turn verification off', () => {
    expect(
      policyProblem({ course_cohort_id: COURSE, enabled: true, interval_seconds: 86_400 }),
    ).toBeNull();
    expect(
      policyProblem({ course_cohort_id: COURSE, enabled: false, interval_seconds: 86_400 }),
    ).toBe('admin.calibrationGovernance.policy.errors.reasonRequired');
    expect(
      policyProblem({
        course_cohort_id: COURSE,
        enabled: false,
        interval_seconds: 86_400,
        reason: 'pausa por mantenimiento',
      }),
    ).toBeNull();
  });

  it('rejects an interval outside the service range and a reason too long', () => {
    for (const interval of [59, 31_536_001, 90.5, Number.NaN]) {
      expect(
        policyProblem({ course_cohort_id: COURSE, enabled: true, interval_seconds: interval }),
      ).toBe('admin.calibrationGovernance.policy.errors.interval');
    }
    expect(
      policyProblem({
        course_cohort_id: COURSE,
        enabled: true,
        interval_seconds: 60,
        reason: 'x'.repeat(501),
      }),
    ).toBe('admin.calibrationGovernance.policy.errors.reasonTooLong');
  });
});

describe('failureStatus', () => {
  it('reads the status of a raw failure and of a problem the auth interceptor wrapped', () => {
    expect(failureStatus(new HttpErrorResponse({ status: 503 }))).toBe(503);
    expect(
      failureStatus(
        new ApiError(
          {
            type: 'about:blank',
            title: 'Not Found',
            status: 404,
            detail: 'x',
            instance: '/x',
            requestId: 'r1',
          },
          null,
        ),
      ),
    ).toBe(404);
    expect(failureStatus(new Error('boom'))).toBe(0);
  });
});

describe('CalibrationGovernanceService (wire contract)', () => {
  let http: HttpTestingController;
  let service: CalibrationGovernanceService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CalibrationGovernanceService);
  });

  afterEach(() => http.verify());

  it('saves the institutional limits with the reason and a request id', () => {
    const update = {
      limits: {
        max_skill_count: 5,
        max_skill_bytes: 65536,
        max_context_tokens: 32000,
        max_requests_per_window: 10,
        window_seconds: 3600,
      },
      effective_from: '2026-10-20T10:00:00.000Z',
    };
    service.updateLimits('Ajuste del cuatrimestre', update).subscribe();

    const save = http.expectOne(req => req.url === '/api/llm/admin/calibration-limits');
    expect(save.request.method).toBe('PUT');
    expect(save.request.params.get('reason')).toBe('Ajuste del cuatrimestre');
    expect(save.request.headers.get('X-Request-Id')).toEqual(expect.any(String));
    expect(save.request.body).toEqual(update);
    save.flush({});
  });

  it('reads the audit trail with the reason and only the filters given', () => {
    service
      .auditEvents({ reason: 'revisión semanal', action: 'x.y', page: 1, size: 20 })
      .subscribe();

    const request = http.expectOne(req => req.url === '/api/llm/admin/audit-events');
    expect(request.request.params.get('reason')).toBe('revisión semanal');
    expect(request.request.params.get('action')).toBe('x.y');
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.has('from')).toBe(false);
    request.flush({ items: [], page: 1, size: 20, total_elements: 0 });
  });

  it('sends the date filters when given', () => {
    service
      .auditEvents({ reason: 'revisión semanal', from: 'a', to: 'b', page: 0, size: 20 })
      .subscribe();

    const request = http.expectOne(req => req.url === '/api/llm/admin/audit-events');
    expect(request.request.params.get('from')).toBe('a');
    expect(request.request.params.get('to')).toBe('b');
    expect(request.request.params.has('action')).toBe(false);
    request.flush({ items: [], page: 0, size: 20, total_elements: 0 });
  });

  it('reads the drafts with the reason and pages', () => {
    service.drafts('auditoría mensual', 0, 20).subscribe();

    const request = http.expectOne(req => req.url === '/api/llm/admin/calibration-drafts');
    expect(request.request.params.get('reason')).toBe('auditoría mensual');
    request.flush({ items: [], page: 0, size: 20, total_elements: 0 });
  });

  it('reads and saves the verification policy of a course with an idempotency key', () => {
    service.policy(COURSE).subscribe();
    service
      .updatePolicy({ course_cohort_id: COURSE, enabled: true, interval_seconds: 3600 }, 'key-1')
      .subscribe();

    const read = http.expectOne(
      req => req.url === '/api/llm/admin/calibration-verification-policy' && req.method === 'GET',
    );
    expect(read.request.params.get('course_id')).toBe(COURSE);
    const save = http.expectOne(req => req.method === 'PUT');
    expect(save.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(save.request.body).toEqual({
      course_cohort_id: COURSE,
      enabled: true,
      interval_seconds: 3600,
    });
    read.flush({});
    save.flush({});
  });
});
