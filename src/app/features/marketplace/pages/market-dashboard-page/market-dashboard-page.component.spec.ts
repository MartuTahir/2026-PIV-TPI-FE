import { provideMarketHeaderTesting } from '../../../../testing/market-header.testing';
import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { MarketResourcesBarComponent } from '../../ui/market-resources-bar/market-resources-bar.component';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseWallet } from '../../data-access/market-header-data.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import {
  BackendAccountState,
  BackendInventory,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CatalogPageComponent } from '../catalog-page/catalog-page.component';
import { MarketDashboardPageComponent } from './market-dashboard-page.component';

@Component({ selector: 'app-catalog-page', template: '' })
class CatalogStub {
  readonly courseId = input<string>();
  readonly showcase = input(false);
  readonly resourcesChanged = output<void>();
}

describe('MarketDashboardPageComponent', () => {
  let fixture: ComponentFixture<MarketDashboardPageComponent>;
  const accountValue = signal<BackendAccountState | undefined>(undefined);
  const inventoryValue = signal<BackendInventory | undefined>(undefined);
  const loading = signal(false);
  const error = signal<unknown>(undefined);
  const student = signal(true);
  const manager = signal(false);
  const reloadAccount = vi.fn();
  const reloadInventory = vi.fn();
  const myItemsResource = vi.fn();
  const wallet = signal<CourseWallet | null | undefined>(undefined);

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    accountValue.set(undefined);
    inventoryValue.set(undefined);
    loading.set(false);
    error.set(undefined);
    student.set(true);
    manager.set(false);
    myItemsResource.mockReturnValue({
      value: inventoryValue,
      isLoading: loading,
      error,
      reload: reloadInventory,
    });
    await TestBed.configureTestingModule({
      imports: [MarketDashboardPageComponent],
      providers: [
        provideMarketHeaderTesting(wallet, reloadAccount, {
          value: accountValue,
          isLoading: loading,
          error,
        }),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: AccountingService,
          useValue: { userAccounting: { value: signal(undefined), error: signal(undefined) } },
        },
        {
          provide: AccountingApiService,
          useValue: { myAccountResource: vi.fn(), myItemsResource },
        },
        {
          provide: CourseMarketContextService,
          useValue: {
            courseName: (): ReturnType<typeof signal<string>> => signal('Curso real'),
            canSeeOwnInventory: student,
            canManageCatalog: manager,
          },
        },
      ],
    })
      .overrideComponent(MarketDashboardPageComponent, {
        remove: { imports: [CatalogPageComponent] },
        add: { imports: [CatalogStub] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(MarketDashboardPageComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.detectChanges();
  });

  it('scopes the inventory query and the shared storefront to the selected course', () => {
    const inventoryCourse = myItemsResource.mock.calls[0][0] as () => string | undefined;
    expect(myItemsResource).toHaveBeenCalledOnce();
    expect(inventoryCourse()).toBe('c-1');
    fixture.componentRef.setInput('courseId', 'c-2');
    fixture.detectChanges();
    expect(inventoryCourse()).toBe('c-2');
    const catalog = fixture.debugElement.query(By.directive(CatalogStub))
      .componentInstance as CatalogStub;
    expect(catalog.courseId()).toBe('c-2');
    expect(catalog.showcase()).toBe(true);
  });

  it('counts owned instances, excludes consumed items and uses the account life limit', () => {
    accountValue.set({ availableBalance: 75, currentLives: 2, maxLives: 8 } as BackendAccountState);
    inventoryValue.set({
      items: [
        {
          itemInstanceId: 's1',
          itemType: 'SHIELD',
          itemName: 'Escudo',
          status: 'EQUIPPED',
          createdDatetime: '',
        },
        {
          itemInstanceId: 's2',
          itemType: 'SHIELD',
          itemName: 'Escudo',
          status: 'RESERVED',
          createdDatetime: '',
        },
        {
          itemInstanceId: 's3',
          itemType: 'SHIELD',
          itemName: 'Escudo',
          status: 'CONSUMED',
          createdDatetime: '',
        },
        {
          itemInstanceId: 'b1',
          itemType: 'BOOST_XP',
          itemName: 'Impulso',
          status: 'AVAILABLE',
          createdDatetime: '',
        },
      ],
    });
    fixture.detectChanges();
    const stats = fixture.debugElement.query(By.directive(MarketResourcesBarComponent))
      .componentInstance as MarketResourcesBarComponent;
    expect([stats.lives(), stats.shields(), stats.items()]).toEqual([2, 2, 3]);
    expect(stats.maxLives()).toBe(8);
  });

  it('shows loading and failure instead of invented resource counts, and retries both reads', () => {
    loading.set(true);
    fixture.detectChanges();
    expect(element().querySelector('generic-skeleton')).not.toBeNull();
    expect(element().querySelector('app-market-resources-bar')).toBeNull();
    loading.set(false);
    error.set(new Error('offline'));
    fixture.detectChanges();
    expect(element().querySelector('app-market-resources-bar')).toBeNull();
    element().querySelector<HTMLButtonElement>('generic-empty-state button')!.click();
    expect(reloadAccount).toHaveBeenCalledOnce();
    expect(reloadInventory).toHaveBeenCalledOnce();
  });

  it('refreshes Accounting after a purchase settles', () => {
    const catalog = fixture.debugElement.query(By.directive(CatalogStub))
      .componentInstance as CatalogStub;
    catalog.resourcesChanged.emit();
    expect(reloadAccount).toHaveBeenCalledOnce();
    expect(reloadInventory).toHaveBeenCalledOnce();
  });

  it('draws the preview layout: the shop beside the three section side cards', () => {
    const dashboard = element().querySelector('.dashboard');
    expect(dashboard?.children.length).toBe(4);
    expect(dashboard?.children[0].classList.contains('shop-widget')).toBe(true);
    const cards = Array.from(element().querySelectorAll('app-market-section-card'));
    expect(cards.map(card => card.querySelector('h2')?.textContent?.trim())).toEqual([
      'Subasta por cerrar',
      'Meta por completarse',
      'Cofre destacado',
    ]);
    for (const card of cards) {
      expect(card.querySelector('.soon generic-icon')).not.toBeNull();
      expect(card.querySelector('.soon p')?.textContent?.trim()).not.toBe('');
    }
  });

  it('links the goals and auctions cards and keeps chest as coming soon', () => {
    const [auction, goals, chest] = Array.from(
      element().querySelectorAll('app-market-section-card'),
    );
    const goalsLink = goals.querySelector('a');
    expect(goalsLink?.getAttribute('href')).toBe('/marketplace/course/c-1/goals');
    expect(goalsLink?.textContent?.trim()).toBe('Ver metas');
    expect(goals.querySelector('generic-badge')).toBeNull();

    const auctionLink = auction.querySelector('a');
    expect(auctionLink?.getAttribute('href')).toBe('/marketplace/course/c-1/auctions');
    expect(auctionLink?.textContent?.trim()).toBe('Ver subastas');
    expect(auction.querySelector('generic-badge')).toBeNull();

    expect(chest.querySelector('.soon generic-badge')?.textContent?.trim()).toBe('Próximamente');
    expect(chest.querySelector('a')).toBeNull();
  });

  it('shows the resources bar with the lives, shields and items values', () => {
    accountValue.set({ availableBalance: 75, currentLives: 4, maxLives: 5 } as BackendAccountState);
    inventoryValue.set({ items: [] });
    fixture.detectChanges();
    const bar = element().querySelector('app-market-resources-bar');
    expect(bar?.querySelector('.lives')?.textContent?.replace(/\s+/g, '')).toBe('4/5');
    expect(bar?.querySelector('.shields')?.textContent?.trim()).toBe('0');
    expect(bar?.querySelector('.items')?.textContent?.trim()).toBe('0');
  });

  it('does not request a personal account or inventory for staff', () => {
    student.set(false);
    fixture.detectChanges();
    expect(fixture.componentInstance.account()).toBeUndefined();
    expect(element().querySelector('.resources')).toBeNull();
  });

  it('replaces the purchase storefront with the catalog management entry for a professor', () => {
    student.set(false);
    manager.set(true);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(CatalogStub))).toBeNull();
    expect(element().querySelector('.resources')).toBeNull();
    const link = element().querySelector<HTMLAnchorElement>('.manage-widget a');
    expect(link?.getAttribute('href')).toBe('/marketplace/manage/c-1');
    expect(link?.textContent?.trim()).toBe('Gestionar vitrina');
  });

  it('keeps the storefront and offers no management entry to a student', () => {
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(CatalogStub))).not.toBeNull();
    expect(element().querySelector('.manage-widget')).toBeNull();
  });

  it('shows neither the storefront nor the management entry when the viewer may do neither', () => {
    student.set(false);
    manager.set(false);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(CatalogStub))).toBeNull();
    expect(element().querySelector('.manage-widget')).toBeNull();
    expect(element().querySelector('a[href^="/marketplace/manage"]')).toBeNull();
    expect(element().querySelector('.dashboard')?.classList.contains('no-shop')).toBe(true);
  });
});
