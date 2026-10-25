import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  COURSE_CREDIT_WRITES_ENABLED,
  CourseCreditCommandsService,
  type CourseCreditCommand,
  isValidCreditAllocation,
} from './course-credit-commands.service';

const command: CourseCreditCommand = {
  subjectId: 'teacher',
  cohortId: 'cohort',
  studentIds: ['student'],
  mode: 'allocation',
  credits: '50000',
  reason: 'Authorized allocation',
};
const base = '/api/llm/courses/cohort/ai-budget/students';

describe('CourseCreditCommandsService', () => {
  let http: HttpTestingController;
  let service: CourseCreditCommandsService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: COURSE_CREDIT_WRITES_ENABLED, useValue: true },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CourseCreditCommandsService);
  });
  afterEach(() => http.verify());
  it('accepts only canonical positive multiples of ten without rounding', () => {
    for (const amount of ['10', '50000', '90071992547409930'])
      expect(isValidCreditAllocation(amount)).toBe(true);
    for (const amount of [
      '',
      '0',
      '00',
      '010',
      '1',
      '11',
      '-10',
      '+10',
      '10.0',
      '10,0',
      '10 ',
      ' 10',
      '10\n',
      '1e3',
      '50_000',
      '100000000000000000000000000000',
    ])
      expect(isValidCreditAllocation(amount)).toBe(false);
  });
  it('sends exact credits and reason to the individual allocation endpoint', () => {
    service.execute(command).subscribe();
    const req = http.expectOne(base + '/student/credit-allocation');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ credits: '50000', reason: command.reason });
    expect(req.request.headers.get('Idempotency-Key')).toMatch(/^[\da-f-]{36}$/);
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({ policy_version: 'CREDITS_V1' });
  });
  it('uses an atomic bulk allocation and never fans it out into monetary writes', () => {
    service.execute({ ...command, studentIds: ['b', 'a', 'a'] }).subscribe();
    const req = http.expectOne(base + '/bulk/credit-allocation');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      student_ids: ['a', 'b'],
      credits: '50000',
      reason: command.reason,
    });
    req.flush({ policy_version: 'CREDITS_V1' });
  });
  it('retains a top-up key on uncertain retries and changes it after confirmed success', () => {
    const topUp = { ...command, mode: 'topUp' as const };
    service.execute(topUp).subscribe({ error: () => undefined });
    const first = http.expectOne(base + '/student/top-ups/credits');
    const key = first.request.headers.get('Idempotency-Key');
    first.flush({}, { status: 503, statusText: 'Unavailable' });
    service.execute({ ...topUp }).subscribe();
    const retry = http.expectOne(base + '/student/top-ups/credits');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    expect(retry.request.body).toEqual({ credits: '50000', reason: command.reason });
    retry.flush({ policy_version: 'CREDITS_V1' });
    service.execute(topUp).subscribe();
    const next = http.expectOne(base + '/student/top-ups/credits');
    expect(next.request.headers.get('Idempotency-Key')).not.toBe(key);
    next.flush({ policy_version: 'CREDITS_V1' });
  });
  it('blocks real requests while deployment is pending', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CourseCreditCommandsService);
    let failed = false;
    service.execute(command).subscribe({
      error: () => {
        failed = true;
      },
    });
    expect(failed).toBe(true);
    http.expectNone(() => true);
  });
});
