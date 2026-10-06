import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';

import { Subscription, take } from 'rxjs';

import { OrderStatusStreamService } from './order-status-stream.service';
import { OrderStatusEvent, isFinalOrderStatus } from './order-status.models';
import { StudentOrdersService } from './student-orders.service';
import { toOrderStatusEvent } from './student-orders.models';

export const ORDER_POLL_INTERVAL_MS = 3000;
export const ORDER_POLL_LIMIT = 60;

/** Component-scoped tracker: bounded GET fallback also covers one-shot SSE servers. */
@Injectable()
export class OrderTrackingService {
  private readonly queries = inject(StudentOrdersService);
  private readonly streams = inject(OrderStatusStreamService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly orderId = signal<string | undefined>(undefined);
  private readonly detail = this.queries.detail(this.orderId);
  private stream?: Subscription;
  private timer?: ReturnType<typeof setInterval>;
  private attempts = 0;
  readonly event = signal<OrderStatusEvent | null>(null);
  readonly interrupted = signal(false);

  constructor() {
    effect(() => {
      if (this.detail.error()) return;
      const order = this.detail.value();
      const current = untracked(this.event);
      if (
        order &&
        String(order.orderId) === current?.orderId &&
        order.courseId === current?.courseId
      ) {
        untracked(() => this.accept(toOrderStatusEvent(order, order.courseId)));
      }
    });
    this.destroyRef.onDestroy(() => this.stop());
  }

  start(initial: OrderStatusEvent): void {
    this.stop();
    this.event.set(initial);
    this.interrupted.set(false);
    if (isFinalOrderStatus(initial.status)) return;
    this.orderId.set(initial.orderId);
    this.stream = this.streams
      .watch(initial.orderId)
      .pipe(take(1))
      .subscribe({
        next: event => {
          if (
            String(event.orderId) === initial.orderId &&
            (!event.courseId || event.courseId === initial.courseId) &&
            (!event.offerId || event.offerId === initial.offerId)
          )
            this.accept({ ...initial, ...event, orderId: String(event.orderId) });
        },
        error: () => this.detail.reload(),
      });
    if (isFinalOrderStatus(this.event()?.status ?? initial.status)) return;
    this.timer = setInterval(() => {
      if (++this.attempts >= ORDER_POLL_LIMIT) {
        this.stop();
        this.interrupted.set(true);
      } else {
        this.detail.reload();
      }
    }, ORDER_POLL_INTERVAL_MS);
  }

  retry(): void {
    const current = this.event();
    if (current) this.start(current);
  }

  reset(): void {
    this.stop();
    this.event.set(null);
    this.interrupted.set(false);
  }

  private accept(event: OrderStatusEvent): void {
    if (
      this.event()?.orderId !== event.orderId ||
      isFinalOrderStatus(this.event()?.status ?? 'PROCESSING')
    )
      return;
    this.event.set(event);
    if (isFinalOrderStatus(event.status)) this.stop();
  }

  private stop(): void {
    this.stream?.unsubscribe();
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.orderId.set(undefined);
    this.attempts = 0;
  }
}
