import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, timeout } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { CreateOrderRequest, CreateOrderResponse } from './orders.models';

/**
 * Longest wait for tpi-market to accept a purchase (`202`). tpi-market answers only
 * after its synchronous Banco hold request, so this must exceed the backend's Banco hold wait
 * (to be confirmed with the backend team). A timed out request may still be processed:
 * callers must retry it with the same idempotency key.
 */
export const PURCHASE_REQUEST_TIMEOUT_MS = 30_000;

/** Options to pass through the case-converter interceptor unchanged: tpi-market is already camelCase. */
const MARKET_REQUEST_OPTIONS = { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) };

/**
 * Purchase commands against tpi-market (US-138). The order is accepted
 * asynchronously (`202`); its final outcome arrives through the order status stream.
 */
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Requests the purchase of one offer. Fails with an RxJS `TimeoutError` after
   * {@link PURCHASE_REQUEST_TIMEOUT_MS}; retries must reuse the same idempotency key.
   */
  createOrder(request: CreateOrderRequest): Observable<CreateOrderResponse> {
    const { courseId, offerId, idempotencyKey } = request;
    return this.httpService
      .post<CreateOrderResponse, Omit<CreateOrderRequest, 'courseId'>>(
        `/api/market/courses/${encodeURIComponent(courseId)}/orders`,
        { offerId, idempotencyKey },
        MARKET_REQUEST_OPTIONS,
      )
      .pipe(timeout(PURCHASE_REQUEST_TIMEOUT_MS));
  }
}
