import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { StudentOrdersPage } from '../../data-access/student-orders.models';
import { StudentOrdersService } from '../../data-access/student-orders.service';
import { StudentOrdersPageComponent } from './student-orders-page.component';

describe('StudentOrdersPageComponent', () => {
  let fixture: ComponentFixture<StudentOrdersPageComponent>;
  const value = signal<StudentOrdersPage | undefined>(undefined);
  const loading = signal(false);
  const error = signal<unknown>(undefined);
  const reload = vi.fn();
  beforeEach(async () => {
    value.set(undefined);
    loading.set(false);
    error.set(undefined);
    reload.mockReset();
    await TestBed.configureTestingModule({
      imports: [StudentOrdersPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: CourseMarketContextService,
          useValue: { courseName: () => signal('Course one'), canSeeOwnInventory: signal(true) },
        },
        {
          provide: StudentOrdersService,
          useValue: { history: () => ({ value, isLoading: loading, error, reload }) },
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
});
