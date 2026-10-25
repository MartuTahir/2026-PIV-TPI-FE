import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { UserAccounting } from '../../../accounting/data-access/accounting.models';
import { CohortRole, CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { ShopCourseItemComponent } from './shop-course-item.component';

function cohort(overrides: Partial<CourseCohortItem> = {}): CourseCohortItem {
  return {
    id: 'c-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-31',
    professorRole: CohortRole.Professor,
    ...overrides,
  };
}

function offer(id: number, coinPrice: number): MarketplaceOffer {
  return {
    id,
    courseId: 'c-1',
    templateId: `t-${id}`,
    itemType: 'SHIELD',
    name: `Oferta ${id}`,
    coinPrice,
    limitedStock: false,
  };
}

function accounting(coinsByCourse: Record<string, number>): UserAccounting {
  return {
    userId: 'u-1',
    courses: Object.entries(coinsByCourse).map(([courseId, coins]) => ({ courseId, coins })),
  } as unknown as UserAccounting;
}

describe('ShopCourseItemComponent', () => {
  let fixture: ComponentFixture<ShopCourseItemComponent>;
  let catalog: ReturnType<typeof vi.fn>;

  const catalogValue = signal<MarketplaceOffer[] | undefined>(undefined);
  const catalogError = signal<unknown>(undefined);
  const accountingValue = signal<UserAccounting | undefined>(undefined);
  const accountingError = signal<unknown>(undefined);

  function text(selector: string): string {
    const node = (fixture.nativeElement as HTMLElement).querySelector(selector);
    return node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  beforeEach(async () => {
    catalogValue.set(undefined);
    catalogError.set(undefined);
    accountingValue.set(undefined);
    accountingError.set(undefined);
    catalog = vi.fn(() => ({ value: catalogValue.asReadonly(), error: catalogError.asReadonly() }));

    await TestBed.configureTestingModule({
      imports: [ShopCourseItemComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: MarketplaceService, useValue: { allOffers: catalog } },
        {
          provide: AccountingService,
          useValue: {
            userAccounting: {
              value: accountingValue.asReadonly(),
              error: accountingError.asReadonly(),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ShopCourseItemComponent);
    fixture.componentRef.setInput('cohort', cohort());
    fixture.detectChanges();
  });

  it('asks the catalog of its own course, once', () => {
    expect(catalog).toHaveBeenCalledTimes(1);
    const courseId = catalog.mock.calls[0]?.[0] as () => string;
    expect(courseId()).toBe('c-1');
  });

  it('shows nothing about reach or balance while both load', () => {
    expect((fixture.nativeElement as HTMLElement).querySelector('.vit-stock')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.wallet-line')).toBeNull();
  });

  it('crosses the balance of its course with the available offers', () => {
    catalogValue.set([offer(1, 50), offer(2, 500)]);
    accountingValue.set(accounting({ 'c-1': 120, 'c-2': 9999 }));
    fixture.detectChanges();

    expect(text('.vit-stock')).toBe('Te alcanza para 1 de 2');
    expect(text('.wallet-line')).toBe('120 monedas');
  });

  it('degrades to a neutral dash when the catalog fails, keeping the balance', () => {
    catalogError.set(new Error('market down'));
    accountingValue.set(accounting({ 'c-1': 120 }));
    fixture.detectChanges();

    expect(text('.vit-stock')).toContain('Recompensas no disponibles');
    expect(text('.wallet-line')).toBe('120 monedas');
    expect(text('.vit-cta')).toContain('Entrar al mercado');
  });

  it('dashes only the balance when the accounting fails or leaves the course out', () => {
    catalogValue.set([offer(1, 50)]);
    accountingError.set(new Error('accounting down'));
    fixture.detectChanges();

    expect(text('.wallet-line')).toContain('Saldo no disponible');
    // The catalog loaded fine, so its line still says what is on sale.
    expect(text('.vit-stock')).toBe('1 recompensa publicada');

    accountingError.set(undefined);
    accountingValue.set(accounting({ 'c-2': 10 }));
    fixture.detectChanges();

    expect(text('.wallet-line')).toContain('Saldo no disponible');
  });

  it('says the vitrina is empty even without a balance', () => {
    catalogValue.set([]);
    accountingError.set(new Error('accounting down'));
    fixture.detectChanges();

    expect(text('.vit-stock')).toBe('Sin recompensas publicadas');
    expect(text('.vit-cta')).toContain('Ver mercado');
  });
});
