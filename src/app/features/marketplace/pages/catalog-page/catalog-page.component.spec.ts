import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, of } from 'rxjs';
import { vi } from 'vitest';

import { LoggerService } from '../../../../core/logger/logger.service';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { CreateOrderRequest, CreateOrderResponse } from '../../data-access/orders.models';
import { OrdersService } from '../../data-access/orders.service';
import { CatalogPageComponent } from './catalog-page.component';

const SHIELD: MarketplaceOffer = {
  id: 7,
  courseId: 'course-1',
  templateId: 'tpl-shield',
  itemType: 'SHIELD',
  name: 'Escudo Rúnico',
  coinPrice: 350,
  limitedStock: true,
  availableStock: 3,
};

const LIFE: MarketplaceOffer = {
  id: 8,
  courseId: 'course-1',
  templateId: 'tpl-life',
  itemType: 'LIFE',
  name: 'Vida Extra',
  coinPrice: 200,
  limitedStock: false,
};

const SOLD_OUT: MarketplaceOffer = {
  id: 9,
  courseId: 'course-1',
  templateId: 'tpl-xp',
  itemType: 'BOOST_XP',
  name: 'Impulso Agotado',
  coinPrice: 100,
  limitedStock: true,
  availableStock: 0,
};

const ACCEPTED_ORDER: CreateOrderResponse = {
  orderId: 'order-1',
  status: 'PROCESSING',
  courseId: 'course-1',
  offerId: 7,
  sseStreamUrl: '/api/market/orders/order-1/stream',
  createdAt: '2026-09-27T10:00:00Z',
};

const KEY_1 = '00000000-0000-4000-8000-000000000001';
const KEY_2 = '00000000-0000-4000-8000-000000000002';

class MarketplaceServiceStub {
  readonly offers = signal<MarketplaceOffer[] | undefined>([SHIELD, LIFE, SOLD_OUT]);

  catalog = vi.fn(
    () =>
      ({
        value: this.offers,
        isLoading: signal(false),
        error: signal<unknown>(undefined),
        reload: vi.fn(),
      }) as unknown as HttpResourceRef<MarketplaceOffer[] | undefined>,
  );
}

class OrdersServiceStub {
  createOrder = vi.fn<(request: CreateOrderRequest) => Observable<CreateOrderResponse>>(() =>
    of(ACCEPTED_ORDER),
  );
}

class LoggerServiceStub {
  error = vi.fn<(message: string, error?: unknown) => void>();
}

describe('CatalogPageComponent', () => {
  let fixture: ComponentFixture<CatalogPageComponent>;
  let host: HTMLElement;
  let orders: OrdersServiceStub;
  let logger: LoggerServiceStub;

  beforeEach(async () => {
    orders = new OrdersServiceStub();
    logger = new LoggerServiceStub();
    vi.spyOn(crypto, 'randomUUID').mockReturnValueOnce(KEY_1).mockReturnValueOnce(KEY_2);

    await TestBed.configureTestingModule({
      imports: [CatalogPageComponent],
      providers: [
        { provide: MarketplaceService, useClass: MarketplaceServiceStub },
        { provide: OrdersService, useValue: orders },
        { provide: LoggerService, useValue: logger },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogPageComponent);
    fixture.componentRef.setInput('courseId', 'course-1');
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function card(name: string): HTMLElement {
    const match = Array.from(host.querySelectorAll<HTMLElement>('app-offer-card')).find(element =>
      element.textContent?.includes(name),
    );
    if (!match) {
      throw new Error(`Offer card "${name}" not found`);
    }
    return match;
  }

  function clickCardPurchase(name: string): void {
    card(name).querySelector<HTMLButtonElement>('app-purchase-button button')?.click();
    fixture.detectChanges();
  }

  function clickCardDetails(name: string): void {
    card(name).querySelector<HTMLButtonElement>('.detail-link')?.click();
    fixture.detectChanges();
  }

  function dialog(): HTMLElement | null {
    return host.querySelector<HTMLElement>('[role="dialog"]');
  }

  function confirmButton(): HTMLButtonElement | null {
    return host.querySelector<HTMLButtonElement>('[role="dialog"] app-offer-purchase button');
  }

  function confirm(): void {
    confirmButton()?.click();
    fixture.detectChanges();
  }

  function failWith(status: number, body: unknown = null): void {
    orders.createOrder.mockImplementationOnce(() => {
      const failed = new Subject<CreateOrderResponse>();
      failed.error(new HttpErrorResponse({ status, error: body, statusText: 'Error' }));
      return failed;
    });
  }

  it('opens the detail modal with the purchase confirmation when the card "Comprar" is clicked', () => {
    clickCardPurchase('Escudo Rúnico');

    expect(dialog()?.textContent).toContain('Escudo Rúnico');
    expect(confirmButton()?.textContent).toContain('Confirmar compra');
    expect(confirmButton()?.closest('footer')).not.toBeNull();
    expect(orders.createOrder).not.toHaveBeenCalled();
  });

  it('no longer shows the "purchase not available yet" placeholder', () => {
    clickCardPurchase('Escudo Rúnico');

    expect(host.textContent).not.toContain('Compra todavía no disponible');
  });

  it('requests the order once with the offer, course and a fresh idempotency key', () => {
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(orders.createOrder).toHaveBeenCalledTimes(1);
    expect(orders.createOrder).toHaveBeenCalledWith({
      offerId: 7,
      courseId: 'course-1',
      idempotencyKey: KEY_1,
    });
  });

  it('sends a single request when the student confirms twice while the first is in flight', () => {
    orders.createOrder.mockReturnValue(new Subject<CreateOrderResponse>());
    clickCardPurchase('Escudo Rúnico');

    confirm();
    fixture.componentInstance.purchase(SHIELD);
    confirm();

    expect(orders.createOrder).toHaveBeenCalledTimes(1);
    expect(confirmButton()?.disabled).toBe(true);
  });

  it('keeps the purchase processing after the order is accepted (202)', () => {
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(fixture.componentInstance.order()).toEqual(ACCEPTED_ORDER);
    expect(confirmButton()?.disabled).toBe(true);
    expect(dialog()?.querySelector('generic-spinner')).not.toBeNull();
  });

  it('re-enables the confirmation, shows the reason and logs it when the request fails', () => {
    failWith(404);
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(confirmButton()?.disabled).toBe(false);
    const callout = dialog()?.querySelector('generic-callout');
    expect(callout?.textContent).toContain('Esta oferta ya no está disponible.');
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('reuses the same idempotency key when retrying after a connection failure', () => {
    failWith(0);
    clickCardPurchase('Escudo Rúnico');
    confirm();
    confirm();

    expect(orders.createOrder).toHaveBeenCalledTimes(2);
    expect(orders.createOrder.mock.calls[0]?.[0].idempotencyKey).toBe(KEY_1);
    expect(orders.createOrder.mock.calls[1]?.[0].idempotencyKey).toBe(KEY_1);
  });

  it('uses a new idempotency key when retrying after a conflict (409)', () => {
    failWith(409, { detail: 'La oferta no tiene stock disponible.' });
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(dialog()?.textContent).toContain('La oferta no tiene stock disponible.');

    confirm();

    expect(orders.createOrder.mock.calls[0]?.[0].idempotencyKey).toBe(KEY_1);
    expect(orders.createOrder.mock.calls[1]?.[0].idempotencyKey).toBe(KEY_2);
  });

  it('uses a new idempotency key when buying a different offer after a connection failure', () => {
    failWith(0);
    clickCardPurchase('Escudo Rúnico');
    confirm();

    clickCardPurchase('Vida Extra');
    confirm();

    expect(orders.createOrder.mock.calls[1]?.[0]).toEqual({
      offerId: 8,
      courseId: 'course-1',
      idempotencyKey: KEY_2,
    });
  });

  it('clears the previous error when opening a different offer', () => {
    failWith(404);
    clickCardPurchase('Escudo Rúnico');
    confirm();

    clickCardDetails('Vida Extra');

    expect(dialog()?.textContent).toContain('Vida Extra');
    expect(dialog()?.querySelector('generic-callout')).toBeNull();
  });

  it('disables the confirmation for an unavailable offer', () => {
    clickCardDetails('Impulso Agotado');

    expect(confirmButton()?.disabled).toBe(true);
  });

  it('blocks confirming another offer while a purchase is in flight', () => {
    orders.createOrder.mockReturnValue(new Subject<CreateOrderResponse>());
    clickCardPurchase('Escudo Rúnico');
    confirm();

    clickCardDetails('Vida Extra');

    expect(confirmButton()?.disabled).toBe(true);
    expect(dialog()?.querySelector('generic-spinner')).toBeNull();
  });
});
