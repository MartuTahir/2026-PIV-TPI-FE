import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, TimeoutError, of } from 'rxjs';
import { vi } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { CreateOrderResponse } from './orders.models';
import { OrdersService, PURCHASE_REQUEST_TIMEOUT_MS } from './orders.service';

const ACCEPTED_ORDER: CreateOrderResponse = {
  orderId: 'order-1',
  status: 'PROCESSING',
  courseId: 'COURSE 1',
  offerId: 7,
  sseStreamUrl: '/api/market/orders/order-1/stream',
  createdAt: '2026-09-27T10:00:00Z',
};

class HttpGenericServiceStub {
  post = vi.fn<(endpoint: string, body: unknown, options?: RequestOptions) => Observable<unknown>>(
    () => of(ACCEPTED_ORDER),
  );
}

describe('OrdersService', () => {
  let service: OrdersService;
  let http: HttpGenericServiceStub;

  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    http = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: http }],
    });
    service = TestBed.inject(OrdersService);
  });

  it('posts the purchase to the course orders endpoint and returns the accepted order', () => {
    let response: CreateOrderResponse | undefined;

    service
      .createOrder({ offerId: 7, courseId: 'COURSE 1', idempotencyKey: 'key-1' })
      .subscribe(order => (response = order));

    expect(http.post).toHaveBeenCalledTimes(1);
    expect(http.post.mock.calls[0]?.[0]).toBe('/api/market/courses/COURSE%201/orders');
    expect(response).toEqual(ACCEPTED_ORDER);
  });

  it('sends only the offer id and idempotency key in the body (courseId goes in the path)', () => {
    service.createOrder({ offerId: 7, courseId: 'c-1', idempotencyKey: 'key-1' }).subscribe();

    expect(http.post.mock.calls[0]?.[1]).toEqual({ offerId: 7, idempotencyKey: 'key-1' });
  });

  it('skips the case conversion because tpi-market is already camelCase', () => {
    service.createOrder({ offerId: 7, courseId: 'c-1', idempotencyKey: 'key-1' }).subscribe();

    const context = http.post.mock.calls[0]?.[2]?.context;
    expect(context).toBeInstanceOf(HttpContext);
    expect(context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('waits 30 seconds for tpi-market to accept the purchase', () => {
    expect(PURCHASE_REQUEST_TIMEOUT_MS).toBe(30_000);
  });

  it('fails with a TimeoutError when tpi-market does not answer in time', () => {
    vi.useFakeTimers();
    http.post.mockReturnValue(NEVER);
    let failure: unknown;

    service
      .createOrder({ offerId: 7, courseId: 'c-1', idempotencyKey: 'key-1' })
      .subscribe({ error: (error: unknown) => (failure = error) });

    vi.advanceTimersByTime(PURCHASE_REQUEST_TIMEOUT_MS - 1);
    expect(failure).toBeUndefined();

    vi.advanceTimersByTime(1);
    expect(failure).toBeInstanceOf(TimeoutError);
  });
});
