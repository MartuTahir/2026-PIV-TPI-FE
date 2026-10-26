import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  COURSE_CREDIT_WRITES_ENABLED,
  CREDIT_COMMAND_LIMITS,
  CourseCreditCommandsService,
  type CourseCreditCommand,
  isValidCreditAllocation,
  isValidCreditReason,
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
    // 9999999999990 is the contract maximum: 13 digits (OpenAPI 4.29.0, maxLength 13).
    for (const amount of ['10', '50000', '9999999999990'])
      expect(isValidCreditAllocation(amount)).toBe(true);
    for (const amount of [
      '99999999999990',
      '90071992547409930',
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
  it('accepts a reason of up to 500 characters and nothing longer or empty', () => {
    expect(isValidCreditReason('x'.repeat(CREDIT_COMMAND_LIMITS.reason))).toBe(true);
    expect(isValidCreditReason('x'.repeat(CREDIT_COMMAND_LIMITS.reason + 1))).toBe(false);
    expect(isValidCreditReason('   ')).toBe(false);
  });
  it.each([
    ['a reason over 500 characters', { reason: 'x'.repeat(501) }],
    ['more than 500 recipients', { studentIds: Array.from({ length: 501 }, (_, i) => `s${i}`) }],
    ['credits of 14 digits', { credits: '99999999999990' }],
  ])('sends nothing for %s', (_label, change) => {
    let failed = false;
    service.execute({ ...command, ...change }).subscribe({
      error: () => {
        failed = true;
      },
    });
    expect(failed).toBe(true);
    http.expectNone(() => true);
  });
  it('sends a bulk allocation of exactly 500 recipients', () => {
    const studentIds = Array.from({ length: CREDIT_COMMAND_LIMITS.recipients }, (_, i) => `s${i}`);
    service.execute({ ...command, studentIds }).subscribe();
    const req = http.expectOne(base + '/bulk/credit-allocation');
    expect((req.request.body as { student_ids: string[] }).student_ids).toHaveLength(500);
    req.flush({ policy_version: 'CREDITS_V1' });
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
