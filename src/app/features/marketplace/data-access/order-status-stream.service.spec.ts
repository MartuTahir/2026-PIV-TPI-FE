import { TestBed } from '@angular/core/testing';

import { EVENT_SOURCE_FACTORY, OrderStatusStreamService } from './order-status-stream.service';
import { OrderStatusEvent } from './order-status.models';

/** Stand-in for EventSource that lets each test push what the backend would send. */
class FakeEventSource {
  readyState = 1;
  isClosed = false;
  onmessage: ((message: MessageEvent<string>) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {}

  close(): void {
    this.isClosed = true;
    this.readyState = 2;
  }

  emit(data: unknown): void {
    this.emitRaw(JSON.stringify(data));
  }

  emitRaw(data: string): void {
    this.onmessage?.(new MessageEvent('message', { data }));
  }

  fail(isConnectionClosed: boolean): void {
    if (isConnectionClosed) {
      this.readyState = 2;
    }
    this.onerror?.();
  }
}

describe('OrderStatusStreamService', () => {
  let service: OrderStatusStreamService;
  let source: FakeEventSource;
  let received: OrderStatusEvent[];
  let hasCompleted: boolean;
  let hasFailed: boolean;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: EVENT_SOURCE_FACTORY,
          useValue: (url: string): EventSource => {
            source = new FakeEventSource(url);
            return source as unknown as EventSource;
          },
        },
      ],
    });
    service = TestBed.inject(OrderStatusStreamService);
    received = [];
    hasCompleted = false;
    hasFailed = false;
  });

  function watch(orderId: string): void {
    service.watch(orderId).subscribe({
      next: event => received.push(event),
      complete: () => (hasCompleted = true),
      error: () => (hasFailed = true),
    });
  }

  it('opens the SSE stream of the given order through the API base URL', () => {
    watch('ord-88391a');

    expect(source.url).toBe('/api/market/orders/stream/ord-88391a');
  });

  it('encodes the order id in the stream URL', () => {
    watch('ord/1');

    expect(source.url).toBe('/api/market/orders/stream/ord%2F1');
  });

  it('emits PROCESSING events without completing', () => {
    watch('ord-1');

    source.emit({ step: 2, status: 'PROCESSING', message: 'FUNDS_HELD_SUCCESSFULLY' });

    expect(received.length).toBe(1);
    expect(hasCompleted).toBe(false);
    expect(source.isClosed).toBe(false);
  });

  it('completes and closes the connection when the order is CONFIRMED', () => {
    watch('ord-1');

    source.emit({ step: 4, status: 'CONFIRMED', message: 'PURCHASE_COMPLETED_SUCCESSFULLY' });

    expect(received[0]?.status).toBe('CONFIRMED');
    expect(hasCompleted).toBe(true);
    expect(source.isClosed).toBe(true);
  });

  it('converts the snake_case keys of the payload to camelCase', () => {
    watch('ord-1');

    source.emit({
      step: 4,
      status: 'CONFIRMED',
      message: 'PURCHASE_COMPLETED_SUCCESSFULLY',
      inventory_item_id: 'inv-8812',
    });

    expect(received[0]?.inventoryItemId).toBe('inv-8812');
    expect('inventory_item_id' in (received[0] ?? {})).toBe(false);
  });

  it('completes when the order FAILED (e.g. insufficient funds)', () => {
    watch('ord-1');

    source.emit({ step: 2, status: 'FAILED', reason: 'INSUFFICIENT_FUNDS' });

    expect(hasCompleted).toBe(true);
  });

  it('errors and closes the connection on an invalid payload', () => {
    watch('ord-1');

    source.emitRaw('not-json');

    expect(hasFailed).toBe(true);
    expect(source.isClosed).toBe(true);
  });

  it('does not error while EventSource is only reconnecting', () => {
    watch('ord-1');

    source.fail(false);

    expect(hasFailed).toBe(false);
  });

  it('errors when the connection is closed for good', () => {
    watch('ord-1');

    source.fail(true);

    expect(hasFailed).toBe(true);
  });

  it('closes the connection on unsubscribe', () => {
    const subscription = service.watch('ord-1').subscribe();

    subscription.unsubscribe();

    expect(source.isClosed).toBe(true);
  });
});
