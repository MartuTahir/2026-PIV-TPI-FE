import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import { BackendInventory } from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { UserAccounting } from '../../../accounting/data-access/accounting.models';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseInventoryPageComponent } from './course-inventory-page.component';

const contextStub: Pick<CourseMarketContextService, 'courseName' | 'canSeeOwnInventory'> = {
  courseName: () => signal<string | null>(null),
  canSeeOwnInventory: signal(true),
};

describe('CourseInventoryPageComponent', () => {
  let fixture: ComponentFixture<CourseInventoryPageComponent>;
  let myItemsResource: ReturnType<typeof vi.fn>;
  const value = signal<BackendInventory | undefined>(undefined);
  const isLoading = signal(false);
  const error = signal<unknown>(undefined);
  const reload = vi.fn();
  const accountingValue = signal<UserAccounting | undefined>(undefined);

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    value.set(undefined);
    accountingValue.set(undefined);
    isLoading.set(false);
    error.set(undefined);
    reload.mockReset();
    myItemsResource = vi.fn(() => ({
      value: value.asReadonly(),
      isLoading: isLoading.asReadonly(),
      error: error.asReadonly(),
      reload,
    }));

    await TestBed.configureTestingModule({
      imports: [CourseInventoryPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: AccountingApiService, useValue: { myItemsResource } },
        { provide: CourseMarketContextService, useValue: contextStub },
        {
          provide: AccountingService,
          useValue: {
            userAccounting: {
              value: accountingValue.asReadonly(),
              error: signal<unknown>(undefined),
            },
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseInventoryPageComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.detectChanges();
  });

  it('asks Accounting for the inventory of the course of the route', () => {
    const courseArg = myItemsResource.mock.calls[0]?.[0] as () => string;
    expect(courseArg()).toBe('c-1');
  });

  it('shows the wallet chip of the course once the balance is known, and hides it before', () => {
    expect(element().querySelector('a.wallet')).toBeNull();

    accountingValue.set({
      userId: 'u-1',
      courses: [{ courseId: 'c-1', coins: 1240 }],
    } as unknown as UserAccounting);
    fixture.detectChanges();

    expect(element().querySelector('a.wallet')?.textContent).toContain('1.240');
  });

  it('keeps the hub header', () => {
    expect(element().querySelector('app-course-market-header')).not.toBeNull();
  });

  it('lists the owned items with their type and status', () => {
    value.set({
      items: [
        {
          itemInstanceId: 'i-1',
          itemName: 'Escudo rúnico',
          itemType: 'SHIELD',
          status: 'EQUIPPED',
          createdDatetime: '2026-09-30T12:00:00Z',
        },
      ],
    });
    fixture.detectChanges();

    const row = element().querySelector('.item-row');
    expect(row?.textContent).toContain('Escudo rúnico');
    expect(row?.textContent).toContain('Escudo');
    expect(row?.textContent).toContain('30/09/2026');
    expect(row?.querySelector('generic-badge')?.textContent).toContain('Equipado');
  });

  it('points to the vitrina when the student owns nothing in the course', () => {
    value.set({ items: [] });
    fixture.detectChanges();

    expect(element().textContent).toContain('Todavía no tenés ítems en este curso');
    expect(element().querySelector('generic-empty-state generic-button')?.textContent).toContain(
      'Ir a la vitrina',
    );
  });

  it('shows an error with a retry when Accounting fails', () => {
    error.set(new Error('accounting down'));
    fixture.detectChanges();

    expect(element().textContent).toContain('No pudimos cargar tu inventario');
    element().querySelector<HTMLButtonElement>('generic-empty-state button')?.click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('shows the spinner while loading inventory', () => {
    isLoading.set(true);
    fixture.detectChanges();

    const spinner = element().querySelector('generic-spinner');
    expect(spinner).not.toBeNull();
    const busy = element().querySelector('.state[aria-busy="true"]');
    expect(busy).not.toBeNull();
    expect(element().querySelector('.item-list')).toBeNull();
  });

  it('shows forbidden empty state without retry button when Accounting returns 403', () => {
    error.set({ status: 403 });
    fixture.detectChanges();

    expect(element().textContent).toContain('Inventario no disponible');
    expect(element().textContent).toContain(
      'Esta sección es exclusiva para alumnos inscriptos en el curso.',
    );
    expect(element().querySelector('generic-empty-state generic-button')?.textContent).toContain(
      'Ir a la vitrina',
    );
    expect(element().querySelector('button')?.textContent).not.toContain('Reintentar');
  });

  const unavailableErrors: [string, unknown][] = [
    ['an ApiError (problem.status) 403', { problem: { status: 403 } }],
    ['an ApiError (problem.status) 404', { problem: { status: 404 } }],
    ['an HttpErrorResponse (status) 403', { status: 403 }],
    ['an HttpErrorResponse (status) 404', { status: 404 }],
  ];

  for (const [label, err] of unavailableErrors) {
    it(`shows the unavailable message without retry for ${label}`, () => {
      error.set(err);
      fixture.detectChanges();

      expect(element().textContent).toContain('Inventario no disponible');
      expect(element().textContent).not.toContain('Reintentar');
    });
  }

  it('keeps the retry for errors that can fix themselves', () => {
    error.set({ status: 500 });
    fixture.detectChanges();

    expect(element().textContent).toContain('No pudimos cargar tu inventario');
    expect(element().textContent).toContain('Reintentar');
  });

  it('shows forbidden empty state when the user is not allowed to view own inventory', () => {
    (contextStub.canSeeOwnInventory as import('@angular/core').WritableSignal<boolean>).set(false);
    fixture.detectChanges();

    expect(element().textContent).toContain('Inventario no disponible');
    expect(element().textContent).toContain(
      'Esta sección es exclusiva para alumnos inscriptos en el curso.',
    );
    expect(element().querySelector('generic-empty-state generic-button')?.textContent).toContain(
      'Ir a la vitrina',
    );
    (contextStub.canSeeOwnInventory as import('@angular/core').WritableSignal<boolean>).set(true);
  });
});
