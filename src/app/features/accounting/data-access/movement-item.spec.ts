import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import {
  MovementItemService,
  chestOrderRefs,
  orderReadFailed,
  toMovementItem,
} from './movement-item';

describe('toMovementItem', () => {
  it('takes the name of the order and the sprite of its item type', () => {
    expect(toMovementItem({ customName: 'Escudo', itemType: 'SHIELD' })).toEqual({
      name: 'Escudo',
      kind: 'shield',
    });
  });

  it('leaves the name out when Mercado sends none, and draws a chest for an unknown type', () => {
    expect(toMovementItem({ customName: ' ', itemType: null })).toEqual({
      name: null,
      kind: 'chest',
    });
  });
});

describe('orderReadFailed', () => {
  it('counts a failure that may pass: the network, the server or a refused read', () => {
    for (const status of [0, 401, 403, 500, 503]) {
      expect(orderReadFailed(new HttpErrorResponse({ status }))).toBe(true);
    }
  });

  it('does not count a 404, which only means Mercado has no such order', () => {
    expect(orderReadFailed(new HttpErrorResponse({ status: 404 }))).toBe(false);
  });

  it('says nothing failed when there is no error', () => {
    expect(orderReadFailed(undefined)).toBe(false);
  });
});

describe('MovementItemService', () => {
  const setup = (): {
    service: MovementItemService;
    http: HttpTestingController;
    stable: () => Promise<void>;
  } => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    return {
      service: TestBed.inject(MovementItemService),
      http: TestBed.inject(HttpTestingController),
      stable: () => TestBed.inject(ApplicationRef).whenStable(),
    };
  };

  it('reads nothing until a purchase is opened', () => {
    const { service, http } = setup();
    TestBed.runInInjectionContext(() => service.orderResource(() => undefined));
    TestBed.tick();

    http.expectNone(() => true);
  });

  it('reads the order by its reference, without the error toast, from the snake_case wire', async () => {
    const { service, http, stable } = setup();
    const resource = TestBed.runInInjectionContext(() => service.orderResource(() => 'uuid-1'));
    TestBed.tick();

    const request = http.expectOne(r => r.url.endsWith('/market/orders/uuid-1'));
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ order_id: 7, custom_name: 'Escudo', item_type: 'SHIELD' });
    await stable();

    expect(resource.value()).toMatchObject({ customName: 'Escudo', itemType: 'SHIELD' });
  });

  it('reads again when another purchase is opened', async () => {
    const { service, http, stable } = setup();
    const ref = signal('uuid-1');
    TestBed.runInInjectionContext(() => service.orderResource(ref));
    TestBed.tick();
    http.expectOne(r => r.url.endsWith('/market/orders/uuid-1')).flush({ custom_name: 'A' });
    await stable();

    ref.set('uuid-2');
    TestBed.tick();

    http.expectOne(r => r.url.endsWith('/market/orders/uuid-2'));
  });

  it('reports a failed read so the detail can leave the item out', async () => {
    const { service, http, stable } = setup();
    const resource = TestBed.runInInjectionContext(() => service.orderResource(() => 'uuid-1'));
    TestBed.tick();

    http
      .expectOne(r => r.url.endsWith('/market/orders/uuid-1'))
      .flush(null, { status: 404, statusText: 'Not Found' });
    await stable();

    expect(resource.hasValue()).toBe(false);
    expect(resource.error()).toBeTruthy();
  });
});

describe('chestOrderRefs', () => {
  it('reads an own order without an offer as a chest', () => {
    expect([
      ...chestOrderRefs([
        { orderRef: 'O-1', offerId: null },
        { orderRef: 'o-2', offerId: 7 },
        { orderRef: 'o-3' },
      ]),
    ]).toEqual(['o-1', 'o-3']);
  });
});
