import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import {
  SKIP_CASE_CONVERSION,
  caseConverterInterceptor,
} from '../../../core/interceptors/case-converter.interceptor';
import { SKIP_ERROR_TOAST } from '../../../core/http';
import { SalesPeriod } from './sales-summary.models';
import { SalesSummaryService } from './sales-summary.service';

const SUMMARY_URL = '/api/market/courses/c-1/sales/summary';

describe('SalesSummaryService', () => {
  let service: SalesSummaryService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(SalesSummaryService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('stays idle without a course id', () => {
    TestBed.runInInjectionContext(() => service.salesSummaryResource(() => undefined));

    TestBed.tick();

    http.expectNone(() => true);
  });

  it('sends no query params for an open period', () => {
    TestBed.runInInjectionContext(() => service.salesSummaryResource(() => 'c-1'));

    TestBed.tick();

    const req = http.expectOne(SUMMARY_URL);
    expect(req.request.urlWithParams).toBe(SUMMARY_URL);
    // The screen shows its own error state.
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({});
  });

  it('sends from and to only when they are set, and re-fetches when they change', () => {
    const period = signal<SalesPeriod>({ from: '2026-03-01' });
    TestBed.runInInjectionContext(() =>
      service.salesSummaryResource(
        () => 'c-1',
        () => period(),
      ),
    );

    TestBed.tick();
    const first = http.expectOne(r => r.url === SUMMARY_URL);
    expect(first.request.params.get('from')).toBe('2026-03-01');
    expect(first.request.params.has('to')).toBe(false);
    first.flush({});

    period.set({ from: '', to: '2026-03-31' });
    TestBed.tick();
    const second = http.expectOne(r => r.url === SUMMARY_URL);
    expect(second.request.params.has('from')).toBe(false);
    expect(second.request.params.get('to')).toBe('2026-03-31');
    second.flush({});
  });

  it('converts the snake_case wire body into the camelCase model', async () => {
    const appRef = TestBed.inject(ApplicationRef);
    const resource = TestBed.runInInjectionContext(() => service.salesSummaryResource(() => 'c-1'));

    TestBed.tick();

    http.expectOne(SUMMARY_URL).flush({
      course_id: 'c-1',
      from: null,
      to: null,
      total_coins_spent: 900,
      confirmed_orders: 6,
      failed_orders: 2,
      offers: [{ offer_id: 7, offer_name: null, units_sold: 6, coins_spent: 900 }],
      failures: [{ reason: 'INSUFFICIENT_FUNDS', count: 2 }],
    });
    await appRef.whenStable();

    expect(resource.value()).toEqual({
      courseId: 'c-1',
      from: null,
      to: null,
      totalCoinsSpent: 900,
      confirmedOrders: 6,
      failedOrders: 2,
      offers: [{ offerId: 7, offerName: null, unitsSold: 6, coinsSpent: 900 }],
      failures: [{ reason: 'INSUFFICIENT_FUNDS', count: 2 }],
    });
  });

  it('does not opt out of the case conversion', () => {
    TestBed.runInInjectionContext(() => service.salesSummaryResource(() => 'c-1'));

    TestBed.tick();

    const req = http.expectOne(SUMMARY_URL);
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(false);
    req.flush({});
  });

  it('asks the purchase history with the period, the person, a chest and the order', () => {
    TestBed.runInInjectionContext(() =>
      service.salesHistoryResource(
        () => 'c-1',
        () => ({
          from: '2026-03-01',
          studentId: 'u-1',
          item: 'chest:3',
          sort: 'coins_spent,desc',
          page: 2,
          size: 10,
        }),
      ),
    );
    TestBed.tick();

    const req = http.expectOne(r => r.url === '/api/market/courses/c-1/sales/history');
    expect(req.request.params.get('student_id')).toBe('u-1');
    expect(req.request.params.get('chest_id')).toBe('3');
    expect(req.request.params.get('offer_id')).toBeNull();
    expect(req.request.params.get('from')).toBe('2026-03-01');
    expect(req.request.params.get('to')).toBeNull();
    expect(req.request.params.get('sort')).toBe('coins_spent,desc');
    expect(req.request.params.get('page')).toBe('2');
    req.flush({});
  });

  it('asks the whole history, newest first, without filters', () => {
    TestBed.runInInjectionContext(() =>
      service.salesHistoryResource(
        () => 'c-1',
        () => ({ item: 'offer:5' }),
      ),
    );
    TestBed.tick();

    const req = http.expectOne(r => r.url === '/api/market/courses/c-1/sales/history');
    expect(req.request.params.get('offer_id')).toBe('5');
    expect(req.request.params.get('student_id')).toBeNull();
    expect(req.request.params.get('sort')).toBe('purchased_at,desc');
    // The panel shows its own error with a retry: no second one from the interceptor.
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(req.request.params.get('page')).toBe('0');
    req.flush({});
  });
});
