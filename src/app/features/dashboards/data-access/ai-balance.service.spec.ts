import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { BackendAiEconomicBalance, toAiEconomicBalance, toUsdAmount } from './ai-balance.models';
import { AI_BALANCE_ENDPOINT, AiBalanceService } from './ai-balance.service';

const BALANCE: BackendAiEconomicBalance = {
  courseCohortId: 'c-1',
  studentId: 's-1',
  allocatedUsd: '5.000000',
  historicalDebitUsd: '0.500000',
  settledUsd: '1.250000',
  reservedUsd: '0.250000',
  availableUsd: '3.000000',
  initializationStatus: 'INITIALIZED',
  enforcement: 'ENFORCE',
  allocationVersion: 'v-1',
  queriedAt: '2026-10-23T12:00:00Z',
};

describe('toUsdAmount', () => {
  const CASES: readonly (readonly [string, string | null | undefined, number | null])[] = [
    ['a decimal string', '12.500000', 12.5],
    ['zero', '0', 0],
    ['an empty string', '', null],
    ['blank spaces', '   ', null],
    ['a null value', null, null],
    ['an undefined value', undefined, null],
    ['text that is not a number', 'abc', null],
    ['infinity', 'Infinity', null],
  ];

  for (const [name, input, expected] of CASES) {
    it(`toUsdAmount_${name.replaceAll(' ', '_')}_returns_${String(expected)}`, () => {
      // GIVEN / WHEN / THEN
      expect(toUsdAmount(input)).toBe(expected);
    });
  }
});

describe('toAiEconomicBalance', () => {
  it('toAiEconomicBalance_wireBalance_convertsEveryAmountToNumber', () => {
    // GIVEN / WHEN
    const balance = toAiEconomicBalance(BALANCE);

    // THEN
    expect(balance.allocatedUsd).toBe(5);
    expect(balance.historicalDebitUsd).toBe(0.5);
    expect(balance.settledUsd).toBe(1.25);
    expect(balance.reservedUsd).toBe(0.25);
    expect(balance.availableUsd).toBe(3);
    expect(balance.enforcement).toBe('ENFORCE');
    expect(balance.queriedAt).toBe('2026-10-23T12:00:00Z');
  });

  it('toAiEconomicBalance_amountThatCannotBeRead_isNullNotZero', () => {
    // GIVEN / WHEN
    const balance = toAiEconomicBalance({ ...BALANCE, availableUsd: 'n/a', queriedAt: null });

    // THEN
    expect(balance.availableUsd).toBeNull();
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
    request.flush(BALANCE);
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();

    // THEN
    expect(balance.value()?.availableUsd).toBe(3);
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
});
