import { HttpErrorResponse } from '@angular/common/http';
import { Signal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { OrdersService } from '../../data-access/orders.service';
import { StudentOrdersPage } from '../../data-access/student-orders.models';
import { StudentOrdersService } from '../../data-access/student-orders.service';
import { StudentOrdersPageComponent } from './student-orders-page.component';

describe('StudentOrdersPageComponent', () => {
  let fixture: ComponentFixture<StudentOrdersPageComponent>;
  const value = signal<StudentOrdersPage | undefined>(undefined);
  const loading = signal(false);
  const error = signal<unknown>(undefined);
  const reload = vi.fn();
  const cancelOrderMock = vi.fn();

  beforeEach(async () => {
    value.set(undefined);
    loading.set(false);
    error.set(undefined);
    reload.mockReset();
    cancelOrderMock.mockReset();
    await TestBed.configureTestingModule({
      imports: [StudentOrdersPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: CourseMarketContextService,
          useValue: {
            courseName: (): Signal<string> => signal('Course one'),
            canSeeOwnInventory: signal(true),
          },
        },
        {
          provide: StudentOrdersService,
          useValue: {
            history: (): {
              value: typeof value;
              isLoading: typeof loading;
              error: typeof error;
              reload: typeof reload;
            } => ({ value, isLoading: loading, error, reload }),
          },
        },
        {
          provide: OrdersService,
          useValue: { cancelOrder: cancelOrderMock },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentOrdersPageComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.detectChanges();
  });
  it('renders personal purchase name, price, date and accessible status', () => {
    value.set({
      content: [
        {
          orderId: 42,
          offerId: 1,
          customName: 'Shield',
          coinPrice: 120,
          status: 'CONFIRMED',
          createdAt: '2026-10-06T12:00:00',
        },
      ],
      page: { number: 0, size: 10, totalElements: 1, totalPages: 1 },
    });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Shield');
    expect(host.querySelectorAll('h1').length).toBe(1);
    expect(host.querySelector('generic-card')).not.toBeNull();
    expect(host.textContent).toContain('120 monedas');
    expect(host.querySelector('app-order-status [aria-live="polite"]')).not.toBeNull();
  });
  it('bounds pagination and resets page when the course changes', () => {
    value.set({ content: [], page: { number: 0, size: 10, totalElements: 21, totalPages: 3 } });
    const component = fixture.componentInstance;
    component.previousPage();
    expect(component.page()).toBe(1);
    component.nextPage();
    component.nextPage();
    component.nextPage();
    expect(component.page()).toBe(3);
    fixture.componentRef.setInput('courseId', 'c-2');
    fixture.detectChanges();
    expect(component.page()).toBe(1);
  });
  it('does not change page while loading', () => {
    value.set({ content: [], page: { number: 0, size: 10, totalElements: 20, totalPages: 2 } });
    loading.set(true);
    fixture.componentInstance.nextPage();
    expect(fixture.componentInstance.page()).toBe(1);
  });

  it('renders cancel button for in-progress order and not for confirmed order', () => {
    value.set({
      content: [
        {
          orderId: 101,
          offerId: 1,
          customName: 'Shield',
          coinPrice: 120,
          status: 'PROCESSING',
          createdAt: '2026-10-06T12:00:00',
        },
        {
          orderId: 102,
          offerId: 2,
          customName: 'Potion',
          coinPrice: 50,
          status: 'CONFIRMED',
          createdAt: '2026-10-06T12:00:00',
        },
      ],
      page: { number: 0, size: 10, totalElements: 2, totalPages: 1 },
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const cancelComponents = host.querySelectorAll('app-cancel-order');
    expect(cancelComponents.length).toBe(1);
    expect(cancelComponents[0]?.textContent).toContain('Cancelar compra');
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

  it('captures error notice on 409 ORDER_NOT_CANCELLABLE failure without reloading history', () => {
    cancelOrderMock.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { error: 'ORDER_NOT_CANCELLABLE' },
          }),
      ),
    );

    fixture.componentInstance.onCancelOrder(101);
    expect(cancelOrderMock).toHaveBeenCalledWith(101);
    expect(reload).not.toHaveBeenCalled();
    expect(fixture.componentInstance.cancelNotices().get(101)).toContain('Ya no se puede cancelar');
  });
});
