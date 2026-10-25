import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, ResourceRef, signal } from '@angular/core';
import { describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import type { BackendCoinsMovement } from './accounting-http/backend-accounting.dto';
import { toWalletMovements } from './accounting-movements';
import { translateEs } from './accounting.fixtures';
import { MovementItemService, matchPurchaseOrders, toMovementItem } from './movement-item';
import { MAX_PAGES_PER_READ } from './read-all-pages';
import type { BackendMarketOrder, BackendMarketOrdersPage } from './movement-item';

const purchase = (
  id: string,
  amount: number,
  at: string,
  type: BackendCoinsMovement['movementType'] = 'DIRECT_PURCHASE_DEBIT',
): BackendCoinsMovement => ({
  id,
  amount,
  balanceAfter: 0,
  movementType: type,
  sourceReferenceId: `uuid-${id}`,
  description: null,
  createdDatetime: at,
  reversionOfId: null,
  reversedByEntryId: null,
});

const order = (
  orderId: number,
  coinPrice: number,
  createdAt: string,
  status = 'CONFIRMED',
): BackendMarketOrder => ({
  orderId,
  coinPrice,
  status,
  createdAt,
  customName: `Item ${orderId}`,
  itemType: 'SHIELD',
});

/** Order id paired with each movement id, `-` when it got none. */
const pairsOf = (coins: BackendCoinsMovement[], orders: BackendMarketOrder[]): string => {
  const movements = toWalletMovements(coins, [], translateEs);
  const paired = matchPurchaseOrders(movements, orders);
  return movements
    .map(movement => `${movement.id}:${paired.get(movement.id)?.orderId ?? '-'}`)
    .reverse()
    .join(' ');
};

describe('toMovementItem', () => {
  it('takes the name of the order and the sprite of its item type', () => {
    expect(toMovementItem(order(1, 350, '2026-10-19T20:53:17'))).toEqual({
      name: 'Item 1',
      kind: 'shield',
    });
  });

  it('leaves the name out when Mercado sends none, and draws a chest for an unknown type', () => {
    expect(
      toMovementItem({ ...order(1, 350, '2026-10-19T20:53:17'), customName: ' ', itemType: null }),
    ).toEqual({ name: null, kind: 'chest' });
  });
});

describe('matchPurchaseOrders', () => {
  it('pairs a purchase with the confirmed order of its price created just before it', () => {
    // Mercado sends its dates without a zone, in UTC.
    expect(
      pairsOf(
        [purchase('p', -350, '2026-10-19T20:53:21Z')],
        [order(81, 350, '2026-10-19T20:53:17.271'), order(80, 1, '2026-10-19T20:53:18')],
      ),
    ).toBe('coins-p:81');
  });

  it('gives each order to one purchase only, oldest first', () => {
    expect(
      pairsOf(
        [purchase('a', -350, '2026-10-19T20:00:10Z'), purchase('b', -350, '2026-10-19T20:00:25Z')],
        [order(2, 350, '2026-10-19T20:00:15'), order(1, 350, '2026-10-19T20:00:01')],
      ),
    ).toBe('coins-a:1 coins-b:2');
  });

  it('skips orders that charged nothing, came after the debit or long before it', () => {
    expect(
      pairsOf(
        [purchase('p', -350, '2026-10-19T20:10:00Z')],
        [
          order(1, 350, '2026-10-19T20:09:50', 'CANCELLED'),
          order(2, 350, '2026-10-19T20:10:05'),
          order(3, 350, '2026-10-19T20:05:00'),
        ],
      ),
    ).toBe('coins-p:-');
  });

  it('pairs a purchase with the order whose orderRef is its reference, whatever its time', () => {
    expect(
      pairsOf(
        [purchase('p', -350, '2026-10-21T20:00:00Z')],
        [
          // Same price and just before: the fallback would take it, but it has its own debit.
          { ...order(2, 350, '2026-10-21T19:59:55Z'), orderRef: 'uuid-other' },
          { ...order(1, 350, '2026-10-01T10:00:00Z'), orderRef: 'UUID-P' },
        ],
      ),
    ).toBe('coins-p:1');
  });

  it('pairs by price and time only the purchases left when Mercado sends no orderRef', () => {
    expect(
      pairsOf(
        [purchase('a', -350, '2026-10-21T20:00:10Z'), purchase('b', -350, '2026-10-21T20:00:30Z')],
        [
          { ...order(1, 350, '2026-10-21T20:00:05Z'), orderRef: 'uuid-b' },
          order(2, 350, '2026-10-21T20:00:02'),
        ],
      ),
    ).toBe('coins-a:2 coins-b:1');
  });

  it('pairs won auctions too, and nothing else', () => {
    const coins = [
      purchase('w', -90, '2026-10-19T20:00:10Z', 'AUCTION_WIN_DEBIT'),
      { ...purchase('c', 90, '2026-10-19T20:00:20Z'), movementType: 'CHALLENGE_CREDIT' as const },
    ];

    expect(pairsOf(coins, [order(7, 90, '2026-10-19T20:00:05')])).toBe('coins-w:7 coins-c:-');
  });
});

describe('MovementItemService', () => {
  it('reads the latest orders of the course only once asked, without the error toast', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const courseId = signal<string | undefined>(undefined);
    const orders = TestBed.runInInjectionContext(() =>
      TestBed.inject(MovementItemService).ordersResource(() => courseId()),
    );

    TestBed.tick();
    http.expectNone(() => true);

    courseId.set('c-1');
    TestBed.tick();
    const request = http.expectOne(r => r.url.endsWith('/market/orders'));

    expect(request.request.params.get('courseId')).toBe('c-1');
    expect(request.request.params.get('size')).toBe('100');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ content: [order(1, 350, '2026-10-19T20:53:17')] });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(orders.value()?.content).toHaveLength(1);
    http.verify();
  });

  describe('over several pages', () => {
    const setup = (): {
      http: HttpTestingController;
      orders: ResourceRef<BackendMarketOrdersPage | undefined>;
    } => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      const http = TestBed.inject(HttpTestingController);
      const orders = TestBed.runInInjectionContext(() =>
        TestBed.inject(MovementItemService).ordersResource(() => 'c-1'),
      );
      TestBed.tick();
      return { http, orders };
    };
    const isOrders = (r: { url: string }): boolean => r.url.endsWith('/market/orders');
    /** A page the way Mercado answers it: the counters nested under `page`. */
    const ordersPage = (
      content: BackendMarketOrder[],
      totalPages: number,
    ): BackendMarketOrdersPage => ({
      content,
      page: { number: 0, size: 100, totalElements: totalPages * 100, totalPages },
    });
    const pageOf = (id: number, totalPages: number): BackendMarketOrdersPage =>
      ordersPage([order(id, 350, '2026-10-19T20:53:17')], totalPages);

    it('reads the later pages and merges every order, newest first', async () => {
      const { http, orders } = setup();

      http.expectOne(isOrders).flush(pageOf(30, 3));
      const later = http.match(isOrders);
      expect(later.map(r => r.request.params.get('page'))).toEqual(['1', '2']);
      later[1].flush(pageOf(10, 3));
      later[0].flush(pageOf(20, 3));
      await TestBed.inject(ApplicationRef).whenStable();

      expect(orders.value()?.content.map(o => o.orderId)).toEqual([30, 20, 10]);
      http.verify();
    });

    it('stops at the cap of pages', async () => {
      const { http, orders } = setup();

      http.expectOne(isOrders).flush(pageOf(100, 25));
      const later = http.match(isOrders);
      expect(later).toHaveLength(MAX_PAGES_PER_READ - 1);
      later.forEach((r, i) => r.flush(pageOf(99 - i, 25)));
      await TestBed.inject(ApplicationRef).whenStable();

      expect(orders.value()?.content).toHaveLength(MAX_PAGES_PER_READ);
      http.verify();
    });

    it('fails as a whole when a later page fails', async () => {
      const { http, orders } = setup();

      http.expectOne(isOrders).flush(pageOf(2, 2));
      http.expectOne(isOrders).flush({}, { status: 500, statusText: 'Server Error' });
      await TestBed.inject(ApplicationRef).whenStable();

      expect(orders.error()).toBeTruthy();
      expect(orders.hasValue()).toBe(false);
      http.verify();
    });

    it('drops an order that moved to the next page because a new one was created meanwhile', async () => {
      const { http, orders } = setup();

      http
        .expectOne(isOrders)
        .flush(
          ordersPage([order(3, 1, '2026-10-19T20:00:03Z'), order(2, 1, '2026-10-19T20:00:02Z')], 2),
        );
      http
        .expectOne(isOrders)
        .flush(
          ordersPage([order(2, 1, '2026-10-19T20:00:02Z'), order(1, 1, '2026-10-19T20:00:01Z')], 2),
        );
      await TestBed.inject(ApplicationRef).whenStable();

      expect(orders.value()?.content.map(o => o.orderId)).toEqual([3, 2, 1]);
      http.verify();
    });

    it('reads every page again on reload', async () => {
      const { http, orders } = setup();
      http.expectOne(isOrders).flush(pageOf(2, 2));
      http.expectOne(isOrders).flush(pageOf(1, 2));
      await TestBed.inject(ApplicationRef).whenStable();

      orders.reload();
      TestBed.tick();

      expect(http.expectOne(isOrders).request.params.get('page')).toBe('0');
      http.verify();
    });

    it('reads one page when the counters are not under `page`', async () => {
      const { http, orders } = setup();

      // A flat `totalPages` is not what Mercado sends, so it must not count as a page count.
      http
        .expectOne(isOrders)
        .flush({ content: [order(1, 1, '2026-10-19T20:00:01Z')], totalPages: 5 });
      await TestBed.inject(ApplicationRef).whenStable();

      expect(orders.value()?.content).toHaveLength(1);
      http.expectNone(isOrders);
      http.verify();
    });

    it('answers one page that no longer claims the size or page count of a single request', async () => {
      const { http, orders } = setup();

      http.expectOne(isOrders).flush(pageOf(2, 2));
      http.expectOne(isOrders).flush(pageOf(1, 2));
      await TestBed.inject(ApplicationRef).whenStable();

      expect(orders.value()?.page).toEqual({
        number: 0,
        size: 2,
        totalElements: 200,
        totalPages: 1,
      });
      http.verify();
    });

    it('still pairs a purchase with an order that came in a later page', async () => {
      const { http, orders } = setup();
      const old = { ...order(1, 350, '2026-10-19T20:00:00Z'), orderRef: 'uuid-a' };
      const recent = { ...order(2, 90, '2026-10-20T20:00:00Z'), orderRef: 'uuid-b' };

      http.expectOne(isOrders).flush(ordersPage([recent], 2));
      http.expectOne(isOrders).flush(ordersPage([old], 2));
      await TestBed.inject(ApplicationRef).whenStable();

      const coins = [
        purchase('a', -350, '2026-10-19T20:00:05Z'),
        purchase('b', -90, '2026-10-20T20:00:05Z'),
      ];
      expect(pairsOf(coins, orders.value()!.content)).toBe('coins-a:1 coins-b:2');
      http.verify();
    });
  });
});

describe('MovementItemService on the wire', () => {
  it('reads the snake_case counters nested under `page` that Mercado sends', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const orders = TestBed.runInInjectionContext(() =>
      TestBed.inject(MovementItemService).ordersResource(() => 'c-1'),
    );
    TestBed.tick();

    const wire = (id: number): object => ({
      content: [
        { order_id: id, coin_price: 90, status: 'CONFIRMED', created_at: '2026-10-19T20:00:00' },
      ],
      page: { size: 100, number: id === 1 ? 0 : 1, total_elements: 101, total_pages: 2 },
    });
    http.expectOne(r => r.url.endsWith('/market/orders')).flush(wire(1));
    const second = http.expectOne(r => r.url.endsWith('/market/orders'));
    expect(second.request.params.get('page')).toBe('1');
    second.flush(wire(2));
    await TestBed.inject(ApplicationRef).whenStable();

    expect(orders.value()?.content.map(o => o.orderId)).toEqual([1, 2]);
    http.verify();
  });
});
