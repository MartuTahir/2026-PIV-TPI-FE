import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { BackendAiEconomicBalance, toAiEconomicBalance, toDecimalUsd } from './ai-balance.models';
import { AI_BALANCE_ENDPOINT, AiBalanceService } from './ai-balance.service';

const BALANCE: BackendAiEconomicBalance = {
  courseCohortId: 'c-1',
  studentId: 's-1',
  allocatedUsd: '5.00000000',
  historicalDebitUsd: '0.50000000',
  settledUsd: '1.25000000',
  reservedUsd: '0.25000000',
  availableUsd: '3.00000000',
  initializationStatus: 'READY',
  enforcement: 'ENFORCE',
  allocationVersion: 'v-1',
  queriedAt: '2026-10-23T12:00:00Z',
};

describe('toDecimalUsd', () => {
  const CASES: readonly (readonly [string, string | null | undefined, string | null])[] = [
    ['a decimal string', '12.5000', '12.5000'],
    ['zero', '0', '0'],
    ['a negative remaining amount', '-0.2500', '-0.2500'],
    ['an amount with spaces around it', ' 3.0000 ', '3.0000'],
    ['an empty string', '', null],
    ['blank spaces', '   ', null],
    ['a null value', null, null],
    ['an undefined value', undefined, null],
    ['text that is not a number', 'abc', null],
    ['infinity', 'Infinity', null],
    ['an exponent notation', '1e3', null],
  ];

  for (const [name, input, expected] of CASES) {
    it(`toDecimalUsd_${name.replaceAll(' ', '_')}_returns_${String(expected)}`, () => {
      // GIVEN / WHEN / THEN
      expect(toDecimalUsd(input)).toBe(expected);
    });
  }
});

describe('toAiEconomicBalance', () => {
  it('toAiEconomicBalance_wireBalance_keepsEveryAmountExactAsAString', () => {
    // GIVEN / WHEN
    const balance = toAiEconomicBalance(BALANCE);

    // THEN
    expect(balance.allocatedUsd).toBe('5.00000000');
    expect(balance.historicalDebitUsd).toBe('0.50000000');
    expect(balance.settledUsd).toBe('1.25000000');
    expect(balance.reservedUsd).toBe('0.25000000');
    expect(balance.availableUsd).toBe('3.00000000');
    expect(balance.enforcement).toBe('ENFORCE');
    expect(balance.allocationVersion).toBe('v-1');
    expect(balance.queriedAt).toBe('2026-10-23T12:00:00Z');
  });

  it('toAiEconomicBalance_amountThatCannotBeRead_isNullNotZero', () => {
    // GIVEN / WHEN
    const balance = toAiEconomicBalance({
      ...BALANCE,
      availableUsd: 'n/a',
      allocationVersion: undefined,
      queriedAt: null,
    });

    // THEN
    expect(balance.availableUsd).toBeNull();
    expect(balance.allocationVersion).toBeNull();
    expect(balance.queriedAt).toBeNull();
  });
});

describe('AiBalanceService', () => {
  let service: AiBalanceService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AiBalanceService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('ownBalanceResource_noCourseYet_sendsNoRequest', () => {
    // GIVEN
    const courseId = signal<string | undefined>(undefined);

    // WHEN
    TestBed.runInInjectionContext(() => service.ownBalanceResource(courseId));
    TestBed.tick();

    // THEN
    http.expectNone(() => true);
  });

  it('ownBalanceResource_courseKnown_asksWithTheSnakeCaseQueryAndMapsTheBalance', async () => {
    // GIVEN
    const courseId = signal<string | undefined>('c-1');
    const balance = TestBed.runInInjectionContext(() => service.ownBalanceResource(courseId));

    // WHEN
    TestBed.tick();
    const request = http.expectOne(
      req =>
        req.url === `/api${AI_BALANCE_ENDPOINT}` && req.params.get('course_cohort_id') === 'c-1',
    );
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(BALANCE);
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();

    // THEN
    expect(balance.value()?.availableUsd).toBe('3.00000000');
    expect(balance.value()?.courseCohortId).toBe('c-1');
  });

  it('ownBalanceResource_courseChanges_asksAgainForTheNewCourse', async () => {
    // GIVEN
    const courseId = signal<string | undefined>('c-1');
    TestBed.runInInjectionContext(() => service.ownBalanceResource(courseId));
    TestBed.tick();
    http.expectOne(req => req.params.get('course_cohort_id') === 'c-1').flush(BALANCE);
    await new Promise(resolve => setTimeout(resolve));

    // WHEN
    courseId.set('c-2');
    TestBed.tick();

    // THEN
    http
      .expectOne(req => req.params.get('course_cohort_id') === 'c-2')
      .flush({ ...BALANCE, courseCohortId: 'c-2' });
  });

  const FAILURES: readonly (readonly [string, number])[] = [
    ['the student is not enrolled', 403],
    ['the service is unavailable', 503],
  ];

  for (const [name, status] of FAILURES) {
    it(`ownBalanceResource_${name.replaceAll(' ', '_')}_keepsTheErrorAndNoValueWithoutToast`, async () => {
      // GIVEN
      const courseId = signal<string | undefined>('c-1');
      const balance = TestBed.runInInjectionContext(() => service.ownBalanceResource(courseId));

      // WHEN
      TestBed.tick();
      const request = http.expectOne(req => req.params.get('course_cohort_id') === 'c-1');
      request.flush({ title: 'problem' }, { status, statusText: 'problem' });
      await new Promise(resolve => setTimeout(resolve));
      TestBed.tick();

      // THEN
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      expect(balance.error()).toBeTruthy();
      expect(balance.hasValue()).toBe(false);
    });
  }
});
