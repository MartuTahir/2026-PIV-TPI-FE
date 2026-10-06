import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Observable, Subject, TimeoutError, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoggerService } from '../../../../core/logger/logger.service';
import { Role } from '../../../../core/models/auth.model';
import {
  ApiError,
  ProblemDetails,
  problemTypeSlug,
} from '../../../../core/models/problem-details.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { elementOf } from '../../../../testing/dom.testing';

import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { PURCHASE_ERROR_MESSAGES } from '../../data-access/orders.errors';
import { CreateOrderRequest, CreateOrderResponse } from '../../data-access/orders.models';
import { OrderTrackingService } from '../../data-access/order-tracking.service';
import { OrderStatusEvent } from '../../data-access/order-status.models';
import { OrdersService } from '../../data-access/orders.service';
import {
  CatalogPageComponent,
  catalogErrorMessage,
  normalizeCatalogSearch,
} from './catalog-page.component';

const trackingStub = {
  event: signal<OrderStatusEvent | null>(null),
  interrupted: signal(false),
  start: vi.fn((event: OrderStatusEvent) => trackingStub.event.set(event)),
  retry: vi.fn(),
  reset: vi.fn(() => trackingStub.event.set(null)),
};
/** Builds the ApiError that authInterceptor throws for a problem+json response. */
function apiError(slug: string, status: number, detail = 'detail'): ApiError {
  const problem: ProblemDetails = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: 'Error',
    status,
    detail,
    instance: '/api/market/courses/COURSE_PROG4_2026/catalog',
    requestId: 'request-1',
  };
  return new ApiError(problem, problemTypeSlug(problem));
}

const OFFER: MarketplaceOffer = {
  id: 1,
  courseId: 'COURSE_PROG4_2026',
  templateId: 'tpl-shield-base',
  itemType: 'SHIELD',
  name: 'Escudo protector',
  coinPrice: 350,
  limitedStock: true,
  availableStock: 4,
  active: true,
  status: 'ACTIVE',
};

/** Cohort context double: the hub header shows this course name. */
const courseClosed = signal(false);
const courseMarketContextStub: Pick<
  CourseMarketContextService,
  'courseName' | 'courseClosed' | 'canSeeOwnInventory'
> = {
  courseName: () => signal<string | null>('Comisión 3K1'),
  courseClosed: () => courseClosed,
  canSeeOwnInventory: signal(true),
};

describe('catalogErrorMessage', () => {
  it('explains a role that cannot open the student storefront', () => {
    expect(catalogErrorMessage(apiError('access-denied', 403))).toContain(
      'Tu rol no tiene acceso a la vitrina de alumnos',
    );
  });

  it('asks to try later when Mercado is unavailable', () => {
    expect(catalogErrorMessage(apiError('service-unavailable', 503))).toBe(
      'Mercado no está disponible en este momento. Probá más tarde.',
    );
  });

  it('uses a safe fallback for unknown failures', () => {
    expect(catalogErrorMessage(new Error('network'))).toBe(
      'No pudimos abrir la vitrina. Volvé a intentarlo.',
    );
  });
});

describe('normalizeCatalogSearch', () => {
  it('preserves the Spanish ñ while ignoring vowel accents', () => {
    expect(normalizeCatalogSearch('NIÑO ÉPICO')).toBe('niño epico');
    expect(normalizeCatalogSearch('niño')).not.toBe(normalizeCatalogSearch('nino'));
  });

  it('ignores case, surrounding whitespace and Spanish accents', () => {
    expect(normalizeCatalogSearch('  ÍTEM ÉPICO  ')).toBe('item epico');
  });
});

describe('CatalogPageComponent with Enrollment Checks (US-1036 · Task #1041)', () => {
  let fixture: ComponentFixture<CatalogPageComponent>;
  let component: CatalogPageComponent;

  const mockValue = signal<MarketplaceOffer[] | undefined>(undefined);
  const mockIsLoading = signal(false);
  const mockError = signal<unknown>(undefined);
  const reloadSpy = vi.fn();

  const fakeResource = {
    value: mockValue.asReadonly(),
    isLoading: mockIsLoading.asReadonly(),
    error: mockError.asReadonly(),
    reload: reloadSpy,
  };

  const fakeMarketplaceService = {
    catalog: (): typeof fakeResource => fakeResource,
  };

  function element(): HTMLElement {
    return elementOf(fixture);
  }

  beforeEach(async () => {
    courseClosed.set(false);
    mockValue.set(undefined);
    mockIsLoading.set(false);
    mockError.set(undefined);
    reloadSpy.mockReset();

    await TestBed.configureTestingModule({
      imports: [CatalogPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: MarketplaceService,
          useValue: fakeMarketplaceService,
        },
        { provide: OrdersService, useValue: { createOrder: vi.fn() } },
        { provide: CourseMarketContextService, useValue: courseMarketContextStub },
      ],
    })
      .overrideComponent(CatalogPageComponent, {
        set: { providers: [{ provide: OrderTrackingService, useValue: trackingStub }] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(CatalogPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
  });

  it('shows the course market header with the course name and its sections', () => {
    mockValue.set([OFFER]);
    fixture.detectChanges();

    const header = element().querySelector('app-course-market-header');
    expect(header?.textContent).toContain('Comisión 3K1');
    expect(header?.textContent).toContain('Cambiar curso');
    const hrefs = Array.from(header?.querySelectorAll<HTMLAnchorElement>('nav a') ?? []).map(a =>
      a.getAttribute('href'),
    );
    expect(hrefs).toEqual([
      '/marketplace/course/COURSE_PROG4_2026',
      '/marketplace/course/COURSE_PROG4_2026/auctions',
      '/marketplace/course/COURSE_PROG4_2026/goals',
      '/marketplace/course/COURSE_PROG4_2026/inventory',
      '/marketplace/course/COURSE_PROG4_2026/orders',
    ]);
  });

  it('filters rendered offers by name, ignoring accents and case', () => {
    mockValue.set([OFFER, { ...OFFER, id: 2, name: 'Vida épica', itemType: 'LIFE' }]);
    fixture.detectChanges();
    const search = element().querySelector<HTMLInputElement>('generic-input input');
    expect(search?.labels?.[0]?.textContent).toContain('Buscar ítems');
    if (!search) throw new Error('Search input not found');
    search.value = 'ÉPICA';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(component.filteredOffers().map(offer => offer.name)).toEqual(['Vida épica']);
    expect(element().querySelectorAll('app-offer-card')).toHaveLength(1);
  });

  it('shows the closed notice and disables every purchase when the course is closed', () => {
    mockValue.set([OFFER, { ...OFFER, id: 2, name: 'Vida épica', itemType: 'LIFE' }]);
    courseClosed.set(true);
    fixture.detectChanges();

    expect(element().textContent).toContain('Curso cerrado');
    expect(element().textContent).toContain('ya no se pueden hacer compras nuevas');
    const buttons = element().querySelectorAll<HTMLButtonElement>('app-purchase-button button');
    expect(buttons.length).toBeGreaterThan(0);
    buttons.forEach(button => expect(button.disabled).toBe(true));
    // The vitrina keeps showing the offers.
    expect(element().querySelectorAll('app-offer-card')).toHaveLength(2);
    expect(component.purchaseViewFor(OFFER).disabled).toBe(true);
  });

  it('does not request an order for a closed course', () => {
    courseClosed.set(true);

    component.purchase(OFFER);

    expect(TestBed.inject(OrdersService).createOrder).not.toHaveBeenCalled();
  });

  it('shows no closed notice while the course is open', () => {
    mockValue.set([OFFER]);
    fixture.detectChanges();

    expect(element().textContent).not.toContain('Curso cerrado');
    expect(component.purchaseViewFor(OFFER).disabled).toBe(false);
  });

  it('distinguishes a search with no results and clears it through the UI', () => {
    mockValue.set([OFFER]);
    component.searchQuery.set('missing');
    fixture.detectChanges();
    expect(element().textContent).toContain('No encontramos ítems con esa búsqueda');
    element().querySelector<HTMLButtonElement>('.search-clear button')?.click();
    fixture.detectChanges();
    expect(component.searchQuery()).toBe('');
    expect(element().querySelectorAll('app-offer-card')).toHaveLength(1);
  });

  it('shows the category empty state when there is no search query', () => {
    mockValue.set([]);
    fixture.detectChanges();
    expect(element().textContent).toContain('No hay recompensas en esta categoría');
    expect(element().textContent).not.toContain('No encontramos ítems con esa búsqueda');
  });

  it('resets the search when changing course', () => {
    component.searchQuery.set('shield');
    fixture.componentRef.setInput('courseId', 'course-2');
    fixture.detectChanges();
    expect(component.searchQuery()).toBe('');
  });

  it('should display offers when query succeeds and student is enrolled (CA1)', () => {
    mockValue.set([OFFER]);
    fixture.detectChanges();

    expect(element().querySelectorAll('app-offer-card')).toHaveLength(1);
    expect(element().textContent).toContain('Escudo protector');
    expect(element().querySelector('app-course-enrollment-notice')).toBeNull();
  });

  it('should display the "no estás cursando esta materia" notice when receiving 403 Forbidden (CA2)', () => {
    const error = new HttpErrorResponse({
      status: 403,
      statusText: 'Forbidden',
      error: {
        type: 'https://tpi.utn.frc/errors/student-not-enrolled',
        title: 'Forbidden',
        status: 403,
        detail: "El alumno con id 'usr-1' no está matriculado en el curso 'COURSE_PROG4'.",
      },
    });

    mockError.set(error);
    fixture.detectChanges();

    const noticeEl = element().querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No estás cursando esta materia');
    expect(noticeEl?.textContent).toContain(
      'El mercado está reservado exclusivamente para estudiantes matriculados en este curso',
    );
  });

  it('should display the not-enrolled notice for the ApiError thrown by authInterceptor (CA2)', () => {
    mockError.set(apiError('student-not-enrolled', 403));
    fixture.detectChanges();

    const noticeEl = element().querySelector('app-course-enrollment-notice');
    expect(noticeEl?.textContent).toContain('No estás cursando esta materia');
  });

  it('should display the "no se pudo verificar tu matrícula" notice with retry on 503 timeout (CA3)', () => {
    mockError.set(apiError('course-service-unavailable', 503));
    fixture.detectChanges();

    const noticeEl = element().querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No se pudo verificar tu matrícula');
    expect(noticeEl?.textContent).toContain('El servicio de Cursos no respondió a tiempo');

    const retryBtn = (noticeEl?.querySelector('.notice-actions generic-button button') ??
      noticeEl?.querySelector('.notice-actions generic-button')) as HTMLElement | null;
    expect(retryBtn).not.toBeNull();

    retryBtn?.click();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('should not treat a role-based access-denied 403 as a missing enrollment', () => {
    mockError.set(apiError('access-denied', 403));
    fixture.detectChanges();

    expect(element().querySelector('app-course-enrollment-notice')).toBeNull();
    expect(element().textContent).toContain('Tu rol no tiene acceso a la vitrina de alumnos');
  });

  it('should display the error placeholder with retry for non-enrollment errors', () => {
    mockError.set(new HttpErrorResponse({ status: 500, statusText: 'Internal Server Error' }));
    fixture.detectChanges();

    expect(element().querySelector('app-course-enrollment-notice')).toBeNull();
    const placeholder = element().querySelector('generic-empty-state');
    expect(placeholder?.textContent).toContain('No pudimos abrir la vitrina. Volvé a intentarlo.');

    const retryBtn = (placeholder?.querySelector('generic-button button') ??
      placeholder?.querySelector('generic-button')) as HTMLElement | null;
    retryBtn?.click();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('should render action enrollment notice when an explicit action rejects with 403', () => {
    mockValue.set([OFFER]);
    fixture.detectChanges();

    component.actionError.set(apiError('student-not-enrolled', 403));
    fixture.detectChanges();

    const noticeEl = element().querySelector('app-course-enrollment-notice');
    expect(noticeEl).not.toBeNull();
    expect(noticeEl?.textContent).toContain('No estás cursando esta materia');

    component.clearActionError();
    fixture.detectChanges();
    expect(element().querySelector('app-course-enrollment-notice')).toBeNull();
  });

  it('closes the offer detail when the course changes', () => {
    mockValue.set([OFFER]);
    fixture.detectChanges();

    component.openPurchaseDialog(OFFER);
    fixture.detectChanges();
    expect(element().querySelector('[role="dialog"]')?.textContent).toContain('Escudo protector');

    fixture.componentRef.setInput('courseId', 'COURSE_OTHER_9999');
    fixture.detectChanges();
    expect(component.selectedOffer()).toBeNull();
    expect(element().querySelector('[role="dialog"]')).toBeNull();
  });

  it('points a user without a selected course back to the course picker', () => {
    fixture.componentRef.setInput('courseId', undefined);
    fixture.detectChanges();

    expect(element().textContent).toContain('Elegí un curso para abrir su vitrina');
    const cta = element().querySelector('generic-button[routerLink="/marketplace"]');
    expect(cta?.textContent).toContain('Elegir curso');
  });
});

describe('CatalogPageComponent · without a course (unreachable through routing)', () => {
  let fixture: ComponentFixture<CatalogPageComponent>;

  const mockValue = signal<MarketplaceOffer[] | undefined>(undefined);
  const mockIsLoading = signal(false);
  const mockError = signal<unknown>(undefined);
  const catalogSpy = vi.fn();

  const fakeResource = {
    value: mockValue.asReadonly(),
    isLoading: mockIsLoading.asReadonly(),
    error: mockError.asReadonly(),
    reload: vi.fn(),
  };

  const fakeMarketplaceService = {
    catalog: (): typeof fakeResource => {
      catalogSpy();
      return fakeResource;
    },
  };

  function element(): HTMLElement {
    return elementOf(fixture);
  }

  async function renderAs(role: Role): Promise<void> {
    mockValue.set(undefined);
    mockIsLoading.set(false);
    mockError.set(undefined);
    catalogSpy.mockReset();

    await TestBed.configureTestingModule({
      imports: [CatalogPageComponent],
      providers: [
        provideRouter([]),
        { provide: MarketplaceService, useValue: fakeMarketplaceService },
        { provide: OrdersService, useValue: { createOrder: vi.fn() } },
        { provide: CourseMarketContextService, useValue: courseMarketContextStub },
      ],
    })
      .overrideComponent(CatalogPageComponent, {
        set: { providers: [{ provide: OrderTrackingService, useValue: trackingStub }] },
      })
      .compileComponents();

    TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));

    fixture = TestBed.createComponent(CatalogPageComponent);
    fixture.componentRef.setInput('courseId', undefined);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('without a course, only points back to the course picker and loads no catalog', async () => {
    await renderAs('STUDENT');

    const cta = element().querySelector('generic-button[routerLink="/marketplace"]');
    expect(cta?.textContent).toContain('Elegir curso');
    expect(element().querySelector('app-course-market-header')).toBeNull();
    // The storefront resource stays idle without a course id.
    expect(catalogSpy).toHaveBeenCalledTimes(1);
  });
});

describe('CatalogPageComponent purchase flow (US-138 · T09)', () => {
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

  type Uuid = ReturnType<typeof crypto.randomUUID>;

  /** Deterministic stand-in for the n-th key generated by `crypto.randomUUID()`. */
  function uuid(n: number): Uuid {
    return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  }

  const KEY_1 = uuid(1);
  const KEY_2 = uuid(2);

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

  let fixture: ComponentFixture<CatalogPageComponent>;
  let host: HTMLElement;
  let orders: OrdersServiceStub;
  let logger: LoggerServiceStub;
  let generatedKeys: number;

  beforeEach(async () => {
    orders = new OrdersServiceStub();
    logger = new LoggerServiceStub();
    generatedKeys = 0;
    vi.spyOn(crypto, 'randomUUID').mockImplementation(() => uuid(++generatedKeys));

    await TestBed.configureTestingModule({
      imports: [CatalogPageComponent],
      providers: [
        provideRouter([]),
        { provide: MarketplaceService, useClass: MarketplaceServiceStub },
        { provide: OrdersService, useValue: orders },
        { provide: CourseMarketContextService, useValue: courseMarketContextStub },
        { provide: LoggerService, useValue: logger },
      ],
    })
      .overrideComponent(CatalogPageComponent, {
        set: { providers: [{ provide: OrderTrackingService, useValue: trackingStub }] },
      })
      .compileComponents();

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

  /** A request that got no response at all (it never became an ApiError). */
  function networkFailure(): HttpErrorResponse {
    return new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' });
  }

  function failWith(error: unknown): void {
    orders.createOrder.mockImplementationOnce(() => {
      const failed = new Subject<CreateOrderResponse>();
      failed.error(error);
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

  it('sends a single request when the student double-clicks the confirmation', () => {
    orders.createOrder.mockReturnValue(new Subject<CreateOrderResponse>());
    clickCardPurchase('Escudo Rúnico');

    // Both clicks land before change detection disables the button.
    const button = confirmButton();
    button?.click();
    button?.click();
    fixture.detectChanges();

    expect(orders.createOrder).toHaveBeenCalledTimes(1);
    expect(confirmButton()?.disabled).toBe(true);
  });

  it('sends a single request when the student confirms again while the first is in flight', () => {
    orders.createOrder.mockReturnValue(new Subject<CreateOrderResponse>());
    clickCardPurchase('Escudo Rúnico');

    confirm();
    confirm();

    expect(orders.createOrder).toHaveBeenCalledTimes(1);
    expect(confirmButton()?.disabled).toBe(true);
  });

  it('releases the purchase lock after every terminal event without reloading the browser', () => {
    for (const status of [
      'CONFIRMED',
      'REJECTED_INSUFFICIENT_FUNDS',
      'CANCELLED',
      'EXPIRED',
    ] as const) {
      clickCardPurchase('Escudo Rúnico');
      confirm();
      const component = fixture.componentInstance;
      trackingStub.event.set({
        orderId: 'order-1',
        offerId: 7,
        courseId: 'course-1',
        status,
        createdAt: '2026-10-06',
      });
      fixture.detectChanges();
      expect(component.purchaseState().status).toBe('completed');
      expect(component.purchaseViewFor(fixture.componentInstance.offers()[0]).processing).toBe(
        false,
      );
      expect(component.isDetailOpen()).toBe(false);
    }
  });

  it('keeps the dialog open and exposes problem details and validated field errors', () => {
    const error = apiError(
      'catalog-offer-out-of-stock',
      409,
      'Stock changed; choose another offer.',
    );
    Object.assign(error.problem, {
      errors: [{ field: 'offerId', message: 'Offer unavailable' }, null],
    });
    failWith(error);
    clickCardPurchase('Escudo Rúnico');
    confirm();
    expect(dialog()?.textContent).toContain('Stock changed; choose another offer.');
    expect(dialog()?.textContent).toContain('offerId: Offer unavailable');
    expect(dialog()?.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('ignores the old request when navigating A to B to A during another purchase', () => {
    const oldRequest = new Subject<CreateOrderResponse>();
    const newRequest = new Subject<CreateOrderResponse>();
    orders.createOrder.mockReturnValueOnce(oldRequest).mockReturnValueOnce(newRequest);
    clickCardPurchase('Escudo Rúnico');
    confirm();
    fixture.componentRef.setInput('courseId', 'course-2');
    fixture.detectChanges();
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.detectChanges();
    clickCardPurchase('Escudo Rúnico');
    confirm();
    const starts = trackingStub.start.mock.calls.length;
    oldRequest.next({ ...ACCEPTED_ORDER, orderId: 'old-order' });
    fixture.detectChanges();
    expect(fixture.componentInstance.purchaseState().status).toBe('processing');
    expect(trackingStub.start.mock.calls.length).toBe(starts);
    newRequest.next({ ...ACCEPTED_ORDER, orderId: 'new-order' });
    fixture.detectChanges();
    expect(trackingStub.event()?.orderId).toBe('new-order');
  });

  it('keeps the purchase processing after the order is accepted (202)', () => {
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(confirmButton()?.disabled).toBe(true);
    expect(dialog()?.querySelector('generic-spinner')).not.toBeNull();
  });

  it('re-enables the confirmation, shows the reason and logs it when the request fails', () => {
    failWith(apiError('catalog-offer-not-found', 404));
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(confirmButton()?.disabled).toBe(false);
    const callout = dialog()?.querySelector('generic-callout');
    expect(callout?.textContent).toContain('Esta oferta ya no está disponible.');
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('logs a failed purchase with the ids needed to trace it', () => {
    const failure = apiError('catalog-offer-out-of-stock', 409, 'Sin stock.');
    failWith(failure);
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(logger.error).toHaveBeenCalledWith('Marketplace purchase request failed', {
      offerId: 7,
      courseId: 'course-1',
      idempotencyKey: KEY_1,
      status: 409,
      slug: 'catalog-offer-out-of-stock',
      requestId: 'request-1',
      message: 'Sin stock.',
      error: failure,
    });
  });

  it('reuses the same idempotency key when retrying after a connection failure', () => {
    failWith(networkFailure());
    clickCardPurchase('Escudo Rúnico');
    confirm();
    confirm();

    expect(orders.createOrder).toHaveBeenCalledTimes(2);
    expect(orders.createOrder.mock.calls[0]?.[0].idempotencyKey).toBe(KEY_1);
    expect(orders.createOrder.mock.calls[1]?.[0].idempotencyKey).toBe(KEY_1);
  });

  it('treats a timed out request as a connection failure and retries with the same key', () => {
    failWith(new TimeoutError());
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(confirmButton()?.disabled).toBe(false);
    expect(dialog()?.querySelector('generic-callout')?.textContent).toContain(
      PURCHASE_ERROR_MESSAGES.CONNECTION,
    );

    confirm();

    expect(orders.createOrder).toHaveBeenCalledTimes(2);
    expect(orders.createOrder.mock.calls[1]?.[0].idempotencyKey).toBe(KEY_1);
  });

  it('uses a new idempotency key when retrying after a conflict (409)', () => {
    failWith(
      apiError(
        'catalog-offer-out-of-stock',
        409,
        "La oferta con id '7' no tiene stock disponible.",
      ),
    );
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(dialog()?.querySelector('generic-callout')?.textContent).toContain(
      PURCHASE_ERROR_MESSAGES.OUT_OF_STOCK,
    );
    expect(dialog()?.textContent).toContain("id '7'");

    confirm();

    expect(orders.createOrder.mock.calls[0]?.[0].idempotencyKey).toBe(KEY_1);
    expect(orders.createOrder.mock.calls[1]?.[0].idempotencyKey).toBe(KEY_2);
  });

  it('explains an unpublished offer (409) alongside the RFC problem detail', () => {
    failWith(
      apiError(
        'catalog-offer-inactive',
        409,
        "La oferta con id '7' no está publicada actualmente.",
      ),
    );
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(dialog()?.querySelector('generic-callout')?.textContent).toContain(
      PURCHASE_ERROR_MESSAGES.OFFER_INACTIVE,
    );
    expect(dialog()?.textContent).toContain("id '7'");
  });

  it('shows the generic message, logs it and uses a new key after an unexpected error', () => {
    failWith(new Error('boom'));
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(dialog()?.querySelector('generic-callout')?.textContent).toContain(
      PURCHASE_ERROR_MESSAGES.GENERIC,
    );
    expect(logger.error).toHaveBeenCalledTimes(1);

    confirm();

    expect(orders.createOrder.mock.calls[1]?.[0].idempotencyKey).toBe(KEY_2);
  });

  it('keeps a late failure on its own offer while another offer is open', () => {
    const pendingShield = new Subject<CreateOrderResponse>();
    orders.createOrder.mockReturnValueOnce(pendingShield);
    clickCardPurchase('Escudo Rúnico');
    confirm();

    clickCardPurchase('Vida Extra');
    expect(confirmButton()?.disabled).toBe(true);

    pendingShield.error(
      apiError(
        'catalog-offer-out-of-stock',
        409,
        "La oferta con id '7' no tiene stock disponible.",
      ),
    );
    fixture.detectChanges();

    expect(dialog()?.textContent).toContain('Vida Extra');
    expect(dialog()?.querySelector('generic-callout')).toBeNull();
    expect(confirmButton()?.disabled).toBe(false);

    clickCardPurchase('Escudo Rúnico');

    expect(dialog()?.querySelector('generic-callout')?.textContent).toContain(
      PURCHASE_ERROR_MESSAGES.OUT_OF_STOCK,
    );
  });

  it('keeps the failure when the student reopens the same offer', () => {
    failWith(apiError('catalog-offer-not-found', 404));
    clickCardPurchase('Escudo Rúnico');
    confirm();

    clickCardPurchase('Escudo Rúnico');

    expect(dialog()?.querySelector('generic-callout')?.textContent).toContain(
      PURCHASE_ERROR_MESSAGES.OFFER_GONE,
    );
  });

  it('forgets a failed purchase when the course changes', () => {
    failWith(apiError('catalog-offer-not-found', 404));
    clickCardPurchase('Escudo Rúnico');
    confirm();

    fixture.componentRef.setInput('courseId', 'course-2');
    fixture.detectChanges();
    clickCardPurchase('Escudo Rúnico');

    expect(dialog()?.querySelector('generic-callout')).toBeNull();
    expect(confirmButton()?.disabled).toBe(false);
  });

  it('ignores the late answer of a purchase started in the previous course', () => {
    const pendingShield = new Subject<CreateOrderResponse>();
    orders.createOrder.mockReturnValueOnce(pendingShield);
    clickCardPurchase('Escudo Rúnico');
    confirm();

    fixture.componentRef.setInput('courseId', 'course-2');
    fixture.detectChanges();
    clickCardPurchase('Escudo Rúnico');
    expect(confirmButton()?.disabled).toBe(false);

    pendingShield.error(apiError('catalog-offer-not-found', 404));
    fixture.detectChanges();

    expect(dialog()?.querySelector('generic-callout')).toBeNull();
    expect(confirmButton()?.disabled).toBe(false);
  });

  it('keeps the key of the current purchase when a request from the previous course answers', () => {
    const pendingShield = new Subject<CreateOrderResponse>();
    orders.createOrder.mockReturnValueOnce(pendingShield);
    clickCardPurchase('Escudo Rúnico');
    confirm();

    (TestBed.inject(MarketplaceService) as unknown as MarketplaceServiceStub).offers.update(
      offers => offers?.map(offer => ({ ...offer, courseId: 'course-2' })),
    );
    fixture.componentRef.setInput('courseId', 'course-2');
    fixture.detectChanges();
    failWith(networkFailure());
    clickCardPurchase('Vida Extra');
    confirm();

    pendingShield.next(ACCEPTED_ORDER);
    pendingShield.complete();
    confirm();

    expect(orders.createOrder.mock.calls[1]?.[0].idempotencyKey).toBe(KEY_2);
    expect(orders.createOrder.mock.calls[2]?.[0].idempotencyKey).toBe(KEY_2);
  });

  it('uses a new idempotency key when buying a different offer after a connection failure', () => {
    failWith(networkFailure());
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

  it('keeps the retry key of an offer while another offer fails', () => {
    failWith(new TimeoutError());
    clickCardPurchase('Escudo Rúnico');
    confirm();

    failWith(apiError('catalog-offer-not-found', 404));
    clickCardPurchase('Vida Extra');
    confirm();

    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(orders.createOrder.mock.calls[1]?.[0].idempotencyKey).toBe(KEY_2);
    expect(orders.createOrder.mock.calls[2]?.[0]).toEqual({
      offerId: 7,
      courseId: 'course-1',
      idempotencyKey: KEY_1,
    });
  });

  it('uses a new idempotency key for the same offer in another course', () => {
    failWith(networkFailure());
    clickCardPurchase('Escudo Rúnico');
    confirm();

    const marketplace = TestBed.inject(MarketplaceService) as unknown as MarketplaceServiceStub;
    marketplace.offers.set([{ ...SHIELD, courseId: 'course-2' }]);
    fixture.componentRef.setInput('courseId', 'course-2');
    fixture.detectChanges();
    clickCardPurchase('Escudo Rúnico');
    confirm();

    expect(orders.createOrder.mock.calls[1]?.[0]).toEqual({
      offerId: 7,
      courseId: 'course-2',
      idempotencyKey: KEY_2,
    });
  });

  it('clears the previous error when opening a different offer', () => {
    failWith(apiError('catalog-offer-not-found', 404));
    clickCardPurchase('Escudo Rúnico');
    confirm();

    clickCardPurchase('Vida Extra');

    expect(dialog()?.textContent).toContain('Vida Extra');
    expect(dialog()?.querySelector('generic-callout')).toBeNull();
  });

  it('shows sold-out details from the UI without allowing a purchase dialog', () => {
    const soldOutCard = card('Impulso Agotado');
    soldOutCard.querySelector<HTMLButtonElement>('.detail-action button')?.click();
    fixture.detectChanges();

    expect(soldOutCard.querySelector('.flip-shell')?.classList.contains('is-flipped')).toBe(true);
    const button = soldOutCard.querySelector<HTMLButtonElement>(
      '.offer-face-back app-purchase-button button',
    );
    expect(button?.disabled).toBe(true);
    button?.click();
    fixture.detectChanges();
    expect(dialog()).toBeNull();
    expect(orders.createOrder).not.toHaveBeenCalled();
  });

  it('blocks confirming another offer while a purchase is in flight', () => {
    orders.createOrder.mockReturnValue(new Subject<CreateOrderResponse>());
    clickCardPurchase('Escudo Rúnico');
    confirm();

    clickCardPurchase('Vida Extra');

    expect(confirmButton()?.disabled).toBe(true);
    expect(dialog()?.querySelector('generic-spinner')).toBeNull();
  });
});
