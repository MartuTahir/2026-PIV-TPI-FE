import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { StaffEconomyPageComponent } from './staff-economy-page.component';

/** Every figure is unique, so finding it on screen proves which answer it came from. */
const SUMMARY = {
  coins: { inCirculation: 111, earned: 112, spent: 113, reserved: 114, averagePerStudent: 115 },
  lives: { lostTotal: 121, averagePerStudent: 122, studentsWithoutLives: 123 },
  items: { available: 131, equipped: 132, reserved: 133, consumed: 134, revoked: 135 },
};
const STORE_SALES = { totalCoinsSpent: 141 };
const OFFER = {
  id: 1,
  itemType: 'SHIELD',
  name: 'Oferta',
  coinPrice: 7,
  unitsSold: 142,
  active: true,
  configuration: { effectSummary: 'x' },
};
const MOVEMENTS = {
  content: [
    {
      resource: 'COINS',
      studentId: 's1',
      coins: {
        id: 'c1',
        amount: -151,
        balanceAfter: 152,
        movementType: 'DIRECT_PURCHASE_DEBIT',
        sourceReferenceId: 'ORDER-1',
        description: 'internal',
        createdDatetime: '2026-10-08T21:47:00Z',
        reversionOfId: null,
        reversedByEntryId: null,
      },
      lives: null,
      item: null,
      requestedByRole: null,
    },
  ],
  page: 0,
  size: 10,
  totalElements: 1,
  totalPages: 1,
};

describe('StaffEconomyPageComponent', () => {
  let fixture: ComponentFixture<StaffEconomyPageComponent>;
  let http: HttpTestingController;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const cards = (): string =>
    host().querySelector('app-staff-economy-summary')?.textContent?.replace(/\s+/g, ' ') ?? '';

  /** Lets the page render and ask. Not `whenStable`: these specs leave requests open on purpose. */
  async function settle(): Promise<void> {
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
  }

  /** Answers what is pending until nothing new is asked; what `reply` does not know stays open. */
  async function answer(reply: (url: string) => object | undefined): Promise<void> {
    for (let round = 0; round < 6; round++) {
      await settle();
      for (const request of http.match(() => true)) {
        const body = reply(request.request.url);
        if (body !== undefined && !request.cancelled) request.flush(body);
      }
    }
    await settle();
  }

  const backend = (url: string): object | undefined => {
    if (url.endsWith('/economy/movements')) return MOVEMENTS;
    if (url.endsWith('/economy/summary')) return SUMMARY;
    if (url.endsWith('/sales/summary')) return STORE_SALES;
    if (url.endsWith('/sales/history')) {
      return { content: [{ orderRef: 'order-1', itemName: 'Escudo de prueba', units: 2 }] };
    }
    if (url.includes('/catalog/manage')) {
      return {
        content: [OFFER],
        totalPages: 1,
        page: { number: 0, size: 100, totalElements: 1, totalPages: 1 },
      };
    }
    if (url.endsWith('/participants')) {
      return {
        content: [{ userId: 's1', fullName: 'Ana Real', studentNumber: '45678' }],
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      };
    }
    return undefined;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StaffEconomyPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideFakeI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StaffEconomyPageComponent);
    fixture.componentRef.setInput('courseId', 'c1');
  });

  it('shows no figure and no row of its own before the services answer', async () => {
    await settle();
    expect(cards()).not.toMatch(/\d/);
    expect(cards()).toContain('—');
    expect(host().querySelector('app-staff-movements-table')).toBeNull();
  });

  it('shows in each card exactly what the services answered', async () => {
    await answer(backend);
    for (const figure of [
      ...Object.values(SUMMARY.coins),
      ...Object.values(SUMMARY.lives),
      ...Object.values(SUMMARY.items),
      STORE_SALES.totalCoinsSpent,
      OFFER.unitsSold,
    ]) {
      expect(cards()).toContain(String(figure));
    }
  });

  it('takes the coins of the catalog from the sales of Mercado, never from units by price', async () => {
    await answer(backend);
    expect(cards()).toContain('141');
    expect(cards()).not.toContain(String(OFFER.unitsSold * OFFER.coinPrice));
  });

  it('reads a dash, not an estimate, when Mercado does not answer with its sales', async () => {
    await answer(url => (url.endsWith('/sales/summary') ? undefined : backend(url)));
    expect(cards()).toContain(String(OFFER.unitsSold));
    expect(cards()).not.toContain(String(OFFER.unitsSold * OFFER.coinPrice));
  });

  it('fills a row with the student of the roster and the item of Mercado', async () => {
    await answer(backend);
    const table = host().querySelector('app-staff-movements-table');
    expect(table?.textContent).toContain('Ana Real');
    expect(table?.textContent).toContain('45678');
    expect(table?.textContent).toContain('151');

    host().querySelector<HTMLButtonElement>('button.more')?.click();
    await settle();
    expect(table?.textContent).toContain('Escudo de prueba');
    expect(table?.textContent).toContain('152');
  });

  it('does not cancel and repeat its first reads when the debounce applies unchanged filters', async () => {
    await settle();
    const isEconomy = (url: string): boolean =>
      url.endsWith('/economy/movements') || url.endsWith('/economy/summary');
    const first = http.match(request => isEconomy(request.url));
    expect(first.length).toBe(2);

    await new Promise(resolve => setTimeout(resolve, 350));
    await settle();

    expect(first.filter(request => request.cancelled).length).toBe(0);
    expect(http.match(request => isEconomy(request.url)).length).toBe(0);
  });

  it('asks every figure for the same course, and for the whole course by default', async () => {
    await settle();
    const urls = http.match(() => true).map(request => request.request);
    const movements = urls.find(request => request.url.endsWith('/economy/movements'));
    const summary = urls.find(request => request.url.endsWith('/economy/summary'));
    expect(movements?.url).toContain('/courses/c1/');
    // The whole course by default: a screen that opens on this month looks empty when it starts.
    for (const request of [movements, summary]) {
      expect(request?.params.has('from')).toBe(false);
      expect(request?.params.has('to')).toBe(false);
    }
  });
});
