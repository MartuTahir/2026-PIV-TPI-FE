import { provideMarketHeaderTesting } from '../../../../testing/market-header.testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Signal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { OrdersService } from '../../data-access/orders.service';
import { StudentOrder, StudentOrdersPage } from '../../data-access/student-orders.models';
import { StudentOrdersService } from '../../data-access/student-orders.service';
import { fakeHttpResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { StudentOrdersPageComponent } from './student-orders-page.component';

function order(orderId: number, overrides: Partial<StudentOrder> = {}): StudentOrder {
  return {
    orderId,
    offerId: 1,
    customName: `Item ${orderId}`,
    coinPrice: 100,
    status: 'CONFIRMED',
    createdAt: '2026-10-06T12:00:00',
    ...overrides,
  };
}

function pageOf(content: StudentOrder[], totalElements = content.length): StudentOrdersPage {
  return { content, page: { number: 0, size: 100, totalElements, totalPages: 1 } };
}

describe('StudentOrdersPageComponent', () => {
  let fixture: ComponentFixture<StudentOrdersPageComponent>;
  let host: HTMLElement;
  // Throws on value() while in error, like the real httpResource.
  const history = fakeHttpResource<StudentOrdersPage | undefined>(undefined);
  const value = history.value;
  const loading = history.isLoading;
  const error = history.error;
  const canSee = signal(true);
  const reload = history.reload;
  const historyMock = vi.fn();
  const cancelOrderMock = vi.fn();

  function show(content: StudentOrder[], totalElements = content.length): void {
    value.set(pageOf(content, totalElements));
    fixture.detectChanges();
  }

  function rowTexts(): string[] {
    return Array.from(host.querySelectorAll('li.row .name')).map(el => el.textContent.trim());
  }

  beforeEach(async () => {
    value.set(undefined);
    loading.set(false);
    error.set(undefined);
    canSee.set(true);
    reload.mockReset();
    cancelOrderMock.mockReset();
    historyMock.mockReset();
    historyMock.mockImplementation(() => history);
    await TestBed.configureTestingModule({
      imports: [StudentOrdersPageComponent],
      providers: [
        provideMarketHeaderTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: CourseMarketContextService,
          useValue: {
            courseName: (): Signal<string> => signal('Course one'),
            canSeeOwnInventory: canSee,
          },
        },
        { provide: StudentOrdersService, useValue: { history: historyMock } },
        {
          provide: MarketplaceService,
          useValue: { allOffers: vi.fn(() => fakeHttpResource(undefined)) },
        },
        { provide: OrdersService, useValue: { cancelOrder: cancelOrderMock } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentOrdersPageComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
  });

  it('asks Market for one page of the course, sized to the area', () => {
    expect(historyMock).toHaveBeenCalledTimes(1);
    const [, page, size] = historyMock.mock.calls[0] as [unknown, () => number, () => number];
    expect(page()).toBe(1);
    expect(size()).toBe(10);
  });

  it('renders a purchase as a row: name, date, price and accessible status', () => {
    show([order(42, { customName: 'Shield', coinPrice: 120 })]);
    const row = host.querySelector('li.row')!;
    expect(row.textContent).toContain('Shield');
    expect(row.textContent).toContain('06/10/2026 12:00');
    expect(row.textContent).not.toContain('42');
    expect(row.querySelector('.price')?.textContent).toContain('120');
    expect(row.querySelector('app-order-status [aria-live="polite"]')).not.toBeNull();
    expect(row.querySelector('.compact-label.tone-success')?.textContent).toContain('Confirmada');
    expect(row.querySelector('.compact-status p')).toBeNull();
    expect(row.querySelector('.actions')?.children.length).toBe(0);
  });

  it('explains a purchase that did not go through and offers to buy it again', () => {
    show([order(7, { status: 'REJECTED_INSUFFICIENT_FUNDS' })]);
    const row = host.querySelector('li.row')!;
    expect(row.querySelector('.compact-label.tone-danger')).not.toBeNull();
    expect(row.querySelector('.compact-status p')?.textContent).toContain('No te alcanzan');
    const link = row.querySelector('.actions a')!;
    expect(link.textContent).toContain('Volver a comprar');
    expect(link.getAttribute('href')).toBe('/marketplace/course/c-1/catalog');
  });

  it('never offers to buy again a purchase that was charged without the item', () => {
    show([order(8, { settlementMark: 'SETTLED_UNCREDITED' })]);
    expect(host.querySelector('li.row .actions a')).toBeNull();
    expect(host.querySelector('li.row .compact-label.tone-danger')).not.toBeNull();
  });

  it('filters by status and shows the count of each when every purchase is loaded', () => {
    show([
      order(1),
      order(2, { status: 'PROCESSING' }),
      order(3, { status: 'CANCELLED' }),
      order(4, { status: 'EXPIRED' }),
    ]);
    const labels = Array.from(host.querySelectorAll('generic-radio-group label')).map(el =>
      el.textContent.trim(),
    );
    expect(labels.join('|')).toContain('Todas (4)');
    expect(labels.join('|')).toContain('Confirmadas (1)');
    expect(labels.join('|')).toContain('En proceso (1)');
    expect(labels.join('|')).toContain('No se completaron (2)');

    fixture.componentInstance.setStatus('FAILED');
    fixture.detectChanges();
    expect(rowTexts()).toEqual(['Item 3', 'Item 4']);
    fixture.componentInstance.setStatus('PROCESSING');
    fixture.detectChanges();
    expect(rowTexts()).toEqual(['Item 2']);
  });

  it('searches by item name, never by the hidden purchase id', () => {
    show([order(11, { customName: 'Shield' }), order(12, { customName: 'Potion' })]);
    fixture.componentInstance.setQuery('shi');
    fixture.detectChanges();
    expect(rowTexts()).toEqual(['Shield']);
    fixture.componentInstance.setQuery('12');
    fixture.detectChanges();
    expect(host.querySelector('li.row')).toBeNull();
    fixture.componentInstance.setQuery('zzz');
    fixture.detectChanges();
    expect(host.querySelector('li.row')).toBeNull();
    expect(host.textContent).toContain('No hay compras con esos filtros');
  });

  it('sums confirmed and charged-without-delivery purchases as spent', () => {
    show([
      order(1, { coinPrice: 50 }),
      order(2, { coinPrice: 30 }),
      order(3, {
        coinPrice: 40,
        status: 'REJECTED_INSUFFICIENT_FUNDS',
        settlementMark: 'SETTLED_UNCREDITED',
      }),
      order(4, { status: 'EXPIRED' }),
    ]);
    expect(host.querySelector('.spent')?.textContent).toContain('120');
    const summary = host.querySelector('.summary')!;
    expect(summary.textContent).toContain('Compras');
    expect(summary.textContent).toContain('4');
  });

  it('does not invent counts or a spent total when only part of the history is loaded', () => {
    show([order(1), order(2)], 250);
    expect(host.querySelector('.spent')).toBeNull();
    expect(host.querySelector('.summary')?.textContent).toContain('250');
    const labels = host.querySelector('generic-radio-group')?.textContent ?? '';
    expect(labels).toContain('Todas');
    expect(labels).not.toContain('(');
  });

  it('pages on the server: the pager follows the server total and asks the page it moves to', () => {
    show(
      Array.from({ length: 10 }, (_, i) => order(i + 1)),
      23,
    );
    const component = fixture.componentInstance;
    const [, page] = historyMock.mock.calls[0] as [unknown, () => number];
    expect(component.pageSize()).toBe(10);
    expect(host.querySelectorAll('li.row').length).toBe(10);
    expect(host.querySelector('generic-pagination')?.textContent).toContain('23');

    component.page.set(2);
    expect(page()).toBe(3);

    fixture.componentRef.setInput('courseId', 'c-2');
    fixture.detectChanges();
    expect(component.page()).toBe(0);
    expect(page()).toBe(1);
  });

  it('resets search and status when switching courses', () => {
    show([order(11, { customName: 'Shield' })]);
    fixture.componentInstance.setQuery('shield');
    fixture.componentInstance.setStatus('FAILED');
    fixture.componentRef.setInput('courseId', 'c-2');
    fixture.detectChanges();

    expect(fixture.componentInstance.query()).toBe('');
    expect(fixture.componentInstance.status()).toBe('ALL');
  });

  it('filters and searches only the page on screen, without changing the server page', () => {
    show([order(1, { customName: 'Shield' }), order(2, { customName: 'Boost' })], 23);
    fixture.componentInstance.page.set(2);
    fixture.componentInstance.setQuery('shield');
    fixture.detectChanges();
    expect(fixture.componentInstance.page()).toBe(2);
    expect(rowTexts()).toEqual(['Shield']);
  });

  it('hides the pager when everything fits in one page', () => {
    show([order(1), order(2)]);
    expect(host.querySelector('generic-pagination')).toBeNull();
  });

  describe('page size measured from the area', () => {
    let resize: (height: number) => void;

    beforeEach(() => {
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: (entries: unknown[]) => void) {
            resize = (height): void => callback([{ contentRect: { height } }]);
          }
          observe = vi.fn();
          disconnect = vi.fn();
        },
      );
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      fixture = TestBed.createComponent(StudentOrdersPageComponent);
      fixture.componentRef.setInput('courseId', 'c-1');
      fixture.detectChanges();
      host = fixture.nativeElement as HTMLElement;
      show(Array.from({ length: 30 }, (_, i) => order(i + 1)));
    });

    afterEach(() => vi.unstubAllGlobals());

    it('asks Market for as many rows as the measured height holds and follows later resizes', () => {
      // (600 - 56 pager + 8) / (68 + 8) = 7 rows; (300 - 56 + 8) / 76 = 3 rows.
      const [, , size] = historyMock.mock.lastCall as [unknown, unknown, () => number];
      resize(600);
      expect(fixture.componentInstance.pageSize()).toBe(7);
      expect(size()).toBe(7);

      resize(300);
      expect(fixture.componentInstance.pageSize()).toBe(3);
      expect(size()).toBe(3);
    });

    it('always keeps at least one row, however short the area is', () => {
      resize(40);

      expect(fixture.componentInstance.pageSize()).toBe(1);
    });

    it('goes back to the default page size when the window stops being a fixed viewport', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: false }));
      resize(600);

      expect(fixture.componentInstance.pageSize()).toBe(10);
    });
  });

  it('points the empty history at the storefront', () => {
    show([]);
    expect(host.textContent).toContain('Todavía no hay compras');
    const link = host.querySelector('generic-empty-state a')!;
    expect(link.getAttribute('href')).toBe('/marketplace/course/c-1/catalog');
  });

  it('shows the unavailable state instead of the history to someone who cannot see it', () => {
    canSee.set(false);
    fixture.detectChanges();
    expect(host.textContent).toContain('Historial no disponible');
    expect(host.querySelector('.body')).toBeNull();
  });

  it('offers a retry when the history fails to load', () => {
    error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(host.textContent).toContain('No pudimos cargar tus compras');
    const retry = host.querySelector<HTMLElement>('generic-empty-state generic-button')!;
    retry.click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('keeps the purchases on screen while the history reloads after a cancel', () => {
    show([order(101, { status: 'PROCESSING', customName: 'Shield' })]);

    loading.set(true);
    fixture.detectChanges();

    expect(rowTexts()).toEqual(['Shield']);
    expect(host.querySelector('generic-skeleton')).toBeNull();
    expect(host.querySelector('.area')?.getAttribute('aria-busy')).toBe('true');
  });

  it('shows the skeletons only while nothing has loaded yet', () => {
    loading.set(true);
    fixture.detectChanges();

    expect(host.querySelectorAll('generic-skeleton').length).toBeGreaterThan(0);
  });

  it('renders the cancel control only for in-progress purchases', () => {
    show([order(101, { status: 'PROCESSING' }), order(102)]);
    const cancelComponents = host.querySelectorAll('app-cancel-order');
    expect(cancelComponents.length).toBe(1);
    expect(cancelComponents[0]?.textContent).toContain('Cancelar compra');
    expect(cancelComponents[0]?.closest('li')?.textContent).toContain('Cancelar compra');
  });

  it('calls cancelOrder and reloads history on confirmation', () => {
    cancelOrderMock.mockReturnValue(
      of({ orderId: '101', status: 'CANCELLED', cancellationReason: 'CANCELLED_BY_STUDENT' }),
    );

    fixture.componentInstance.onCancelOrder(101);
    expect(cancelOrderMock).toHaveBeenCalledWith(101);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.cancelNotices().get(101)).toBeUndefined();
  });

  it('announces a failed cancellation without reloading history', () => {
    cancelOrderMock.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { error: 'ORDER_NOT_CANCELLABLE' },
          }),
      ),
    );
    show([order(101, { status: 'PROCESSING', customName: 'Shield' })]);

    fixture.componentInstance.onCancelOrder(101);
    fixture.detectChanges();
    expect(cancelOrderMock).toHaveBeenCalledWith(101);
    expect(reload).not.toHaveBeenCalled();
    expect(fixture.componentInstance.cancelNotices().get(101)).toContain('Ya no se puede cancelar');
    const notice = host.querySelector('.cancel-notice')?.textContent;
    expect(notice).toContain('Shield: Ya no se puede cancelar');
    expect(notice).not.toContain('101');
  });
});
