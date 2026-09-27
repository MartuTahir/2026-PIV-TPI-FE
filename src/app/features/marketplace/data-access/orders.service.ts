import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { CreateOrderRequest, CreateOrderResponse } from './orders.models';

/** Options to pass through the case-converter interceptor unchanged: tpi-market is already camelCase. */
const MARKET_REQUEST_OPTIONS = { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) };

/**
 * Purchase commands against tpi-market (US-138). The order is accepted
 * asynchronously (`202`); its final outcome arrives through the order status stream.
 */
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly httpService = inject(HttpGenericService);

  /** Requests the purchase of one offer. Retries must reuse the same idempotency key. */
  createOrder(request: CreateOrderRequest): Observable<CreateOrderResponse> {
    const { courseId, offerId, idempotencyKey } = request;
    return this.httpService.post<CreateOrderResponse, Omit<CreateOrderRequest, 'courseId'>>(
      `/api/market/courses/${encodeURIComponent(courseId)}/orders`,
      { offerId, idempotencyKey },
      MARKET_REQUEST_OPTIONS,
    );
  }
}
