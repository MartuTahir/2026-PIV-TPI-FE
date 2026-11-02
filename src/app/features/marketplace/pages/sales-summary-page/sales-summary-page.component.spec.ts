import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { wireCatalogPage } from '../../data-access/catalog-page.testing';
import { SalesHistoryPage, SalesHistoryQuery } from '../../data-access/sales-summary.models';
import { SalesSummaryService } from '../../data-access/sales-summary.service';
import { SalesSummaryPageComponent } from './sales-summary-page.component';

const SUMMARY_URL = '/api/market/courses/C1/sales/summary';
const CATALOG_URL = '/api/market/courses/C1/catalog/manage?page=0&size=100';

/** The catalog of today (Catálogo stats, item types): offers 1 and 2 of the summary plus a life. */
const WIRE_CATALOG = [
  {
    id: 1,
    course_id: 'C1',
    template_id: 'shield',
    item_type: 'SHIELD',
    name: 'Escudo Arcano',
    coin_price: 350,
    total_stock: 10,
    available_stock: 4,
    units_sold: 6,
    limited_stock: true,
    active: true,
    configuration: { charges: 1, applicable_challenges: 'ALL' },
  },
  {
    id: 2,
    course_id: 'C1',
    template_id: 'boost-xp',
    item_type: 'BOOST_XP',
    name: null,
    coin_price: 50,
    total_stock: null,
    available_stock: null,
    units_sold: 1,
    limited_stock: false,
    active: false,
    configuration: { multiplier: 1.5, boost_mode: 'TTL', duration_minutes: 60 },
  },
  {
    id: 3,
    course_id: 'C1',
    template_id: 'life',
    item_type: 'LIFE',
    name: 'Vida extra',
    coin_price: 150,
    total_stock: null,
    available_stock: null,
    units_sold: 2,
    limited_stock: false,
    active: true,
    configuration: { lives_granted: 1 },
  },
];

const WIRE_SUMMARY = {
  course_id: 'C1',
  from: null,
  to: null,
  total_coins_spent: 2150,
  confirmed_orders: 7,
  failed_orders: 3,
  offers: [
    { offer_id: 1, offer_name: 'Escudo Arcano', units_sold: 6, coins_spent: 2100 },
    { offer_id: 2, offer_name: null, units_sold: 1, coins_spent: 50 },
  ],
  failures: [
    { reason: 'INSUFFICIENT_FUNDS', count: 2 },
    { reason: 'EXPIRED', count: 1 },
  ],
};

const WIRE_EMPTY = {
  course_id: 'C1',
  from: '2026-01-01',
  to: '2026-01-31',
  total_coins_spent: 0,
  confirmed_orders: 0,
  failed_orders: 0,
  offers: [],
  failures: [],
};

/** Twelve offers named Oferta 1..12, so the first page holds ten and the second two. */
const WIRE_MANY_OFFERS = {
  ...WIRE_SUMMARY,
  offers: Array.from({ length: 12 }, (_, index) => ({
    offer_id: index + 1,
    offer_name: 'Oferta ' + (index + 1),
    units_sold: 7 - index,
    coins_spent: 100,
  })),
};

describe('SalesSummaryPageComponent', () => {
  let fixture: ComponentFixture<SalesSummaryPageComponent>;
  let http: HttpTestingController;
  /** The query the page gives the purchase history; the history has its own panel spec. */
  let historyQuery: () => SalesHistoryQuery;

  async function renderAs(role: Role, catalog: 'ok' | 'fails' = 'ok'): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [SalesSummaryPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        courseMarketContextDouble(),
      ],
    }).compileComponents();

    TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(SalesSummaryService), 'salesHistoryResource').mockImplementation(
      (_courseId, query) => {
        historyQuery = query;
        return {
          value: signal(undefined),
          isLoading: signal(false),
          error: signal(undefined),
          hasValue: () => false,
          reload: vi.fn(),
        } as unknown as HttpResourceRef<SalesHistoryPage | undefined>;
      },
    );

    fixture = TestBed.createComponent(SalesSummaryPageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
    TestBed.tick();
    // The Catálogo stats read the catalog of today, apart from the period.
    http
      .match(r => r.url === CATALOG_URL)
      .forEach(request =>
        catalog === 'ok'
          ? request.flush(wireCatalogPage(WIRE_CATALOG))
          : request.flush({}, { status: 500, statusText: 'Server Error' }),
      );
  }

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /** Picks a period preset in the "Período" select. */
  function pickPeriod(value: 'week' | 'month' | 'course' | 'custom'): void {
    const select = elementOf(fixture).querySelector<HTMLSelectElement>('.period select');
    if (!select) throw new Error('No period select');
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function dateInput(label: string): HTMLInputElement {
    if (!elementOf(fixture).querySelector('.period generic-date-field')) {
      pickPeriod('custom');
    }
    const labelElement = Array.from(elementOf(fixture).querySelectorAll('label')).find(
      candidate => candidate.textContent?.trim() === label,
    );
    const input = elementOf(fixture).querySelector<HTMLInputElement>(
      `#${labelElement?.getAttribute('for')}`,
    );
    if (!input) {
      throw new Error(`No date input labelled ${label}`);
    }
    return input;
  }

  /** Types an ISO day the way a person does in the date field: dd/mm/yyyy. */
  function type(input: HTMLInputElement, value: string): void {
    const [year, month, day] = value.split('-');
    input.value = `${day}/${month}/${year}`;
    input.dispatchEvent(new Event('input'));
  }

  /** Waits for the typing pause after which the typed period is applied. */
  async function applyPeriod(): Promise<void> {
    fixture.detectChanges();
    TestBed.tick();
    await sleep(450);
    fixture.detectChanges();
    TestBed.tick();
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(elementOf(fixture).querySelectorAll<HTMLButtonElement>('button')).find(
      candidate => candidate.textContent?.trim() === label,
    );
  }

  it('shows the forbidden state and makes no request for a STUDENT', async () => {
    await renderAs('STUDENT');

    expect(textOf(fixture)).toContain('No tenés permisos para gestionar esta vitrina');
    http.expectNone(() => true);
  });

  it('shows the forbidden state when the backend answers 403', async () => {
    await renderAs('PROFESSOR');

    http
      .expectOne(SUMMARY_URL)
      .flush({ detail: 'Not your course' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    expect(textOf(fixture)).toContain('No tenés permisos para gestionar esta vitrina');
    expect(elementOf(fixture).querySelector('app-sales-summary-stats')).toBeNull();
  });

  it('gives the purchase history the period, the filters and the first page again', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();
    const page = fixture.componentInstance;
    page.historyPage.set(2);
    page.historyStudent.set('u-1');
    page.historyItem.set('chest:3');
    const query = historyQuery();
    expect(query.studentId).toBe('u-1');
    expect(query.item).toBe('chest:3');
    expect(query.page).toBe(0);
    expect(query.size).toBe(10);
    expect(textOf(fixture)).toContain('Historial de compras');
  });

  it('shows a skeleton with a text status while loading', async () => {
    await renderAs('PROFESSOR');
    TestBed.tick();
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('generic-skeleton')).not.toBeNull();
    // A busy ancestor would defer the loading announcement until loading ends.
    expect(
      elementOf(fixture).querySelector('[role="status"]')?.closest('[aria-busy="true"]'),
    ).toBeNull();
    expect(
      elementOf(fixture).querySelector('generic-skeleton')?.closest('[aria-busy="true"]'),
    ).not.toBeNull();
    expect(elementOf(fixture).querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Cargando resumen de ventas...',
    );

    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
  });

  it('renders the stats, the offers and the failures of the summary', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    const element = elementOf(fixture);
    expect(element.querySelector('h1')?.textContent?.trim()).toContain('Análisis ·');
    expect(
      element.querySelector('app-manage-market-header a[aria-current="page"]')?.textContent,
    ).toContain('Análisis');
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Análisis de ventas');
    expect(textOf(element.querySelector('app-sales-summary-stats')!)).toContain(
      'Pedidos fallidos 3',
    );
    const offerRows = element.querySelectorAll('app-sales-offers-table tbody tr');
    expect(offerRows.length).toBe(2);
    expect(textOf(offerRows[0])).toContain('Escudo Arcano');
    expect(textOf(offerRows[1])).toContain('Oferta sin nombre');
    expect(textOf(offerRows[1])).not.toContain('#2');
    const failureRows = element.querySelectorAll('app-sales-failures-table tbody tr');
    expect(failureRows.length).toBe(2);
    expect(textOf(failureRows[0])).toContain('Saldo insuficiente');
    expect(textOf(element)).toContain('falta de stock');
  });

  it('renders an empty period as zeros with the empty messages, not as an error', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(SUMMARY_URL).flush(WIRE_EMPTY);
    await settle();

    expect(textOf(fixture)).toContain('Monedas gastadas 0');
    expect(textOf(fixture)).toContain('No hubo ventas en este período.');
    expect(textOf(fixture)).toContain('No hubo pedidos fallidos en este período.');
    expect(textOf(fixture)).not.toContain('No pudimos cargar');
  });

  it('shows the error with a retry that requests the summary again', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(SUMMARY_URL).flush({}, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(textOf(fixture)).toContain('No pudimos cargar el resumen de ventas');
    expect(textOf(fixture)).toContain('La solicitud falló (estado 500).');
    button('Reintentar')?.click();
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    expect(textOf(fixture)).toContain('Ventas por oferta');
  });

  it('requests the chosen period and clears it again', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    type(dateInput('Desde'), '2026-01-01');
    type(dateInput('Hasta'), '2026-01-31');
    await applyPeriod();
    const requests = http.match(r => r.url === SUMMARY_URL);
    const last = requests[requests.length - 1];
    expect(last.request.params.get('from')).toBe('2026-01-01');
    expect(last.request.params.get('to')).toBe('2026-01-31');
    last.flush(WIRE_EMPTY);
    await settle();

    button('Quitar período')?.click();
    fixture.detectChanges();
    TestBed.tick();
    const cleared = http.expectOne(r => r.url === SUMMARY_URL);
    expect(cleared.request.params.keys()).toEqual([]);
    cleared.flush(WIRE_SUMMARY);
    await settle();

    // Clearing goes back to the whole course.
    expect(elementOf(fixture).querySelector('.period generic-date-field')).toBeNull();
    expect(elementOf(fixture).querySelector<HTMLSelectElement>('.period select')?.value).toBe(
      'course',
    );
  });

  it('requests the last seven days from the preset, ending today', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    pickPeriod('week');
    TestBed.tick();
    const iso = (date: Date): string =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
        date.getDate(),
      ).padStart(2, '0')}`;
    const today = new Date();
    const weekAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    const request = http.expectOne(r => r.url === SUMMARY_URL);
    expect(request.request.params.get('from')).toBe(iso(weekAgo));
    expect(request.request.params.get('to')).toBe(iso(today));
    request.flush(WIRE_EMPTY);
    await settle();
  });

  it('shows the catalog of today apart from the period, and the units sold by item type', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    const catalog = Array.from(
      elementOf(fixture).querySelectorAll('section.catalog-stats dl > div'),
    ).map(stat => textOf(stat).trim());
    expect(catalog).toEqual([
      'Ofertas 3',
      'Activas 2',
      'Unidades vendidas 9',
      // 6 x 350 + 1 x 50 + 2 x 150: units sold at the current price, an approximation.
      'Monedas gastadas 2.450',
    ]);
    // 2.150 coins over 7 confirmed orders.
    expect(textOf(fixture)).toContain('Promedio por pedido 307');
    const types = Array.from(elementOf(fixture).querySelectorAll('.type-row')).map(row =>
      textOf(row).trim(),
    );
    expect(types[0]).toContain('Escudo');
    expect(types[0]).toContain('6');
    expect(types[1]).toContain('Potenciador de XP');
    expect(types[1]).toContain('1');
  });

  it('says the units by type cannot be told when the catalog fails, instead of drawing empty bars', async () => {
    await renderAs('PROFESSOR', 'fails');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    const types = elementOf(fixture).querySelector('section.types');

    expect(types?.querySelectorAll('.type-row').length).toBe(0);
    expect(textOf(types ?? fixture)).toContain('No pudimos leer el catálogo');
  });

  it('waits until typing pauses before requesting the period', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    for (const partial of ['0002-01-01', '0020-01-01', '2026-01-01']) {
      type(dateInput('Desde'), partial);
      fixture.detectChanges();
      TestBed.tick();
      await sleep(100);
    }
    http.expectNone(r => r.url === SUMMARY_URL);

    await applyPeriod();
    const request = http.expectOne(r => r.url === SUMMARY_URL);
    expect(request.request.params.get('from')).toBe('2026-01-01');
    request.flush(WIRE_EMPTY);
  });

  it('blocks a period that starts after it ends and explains why', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    type(dateInput('Desde'), '2026-02-10');
    type(dateInput('Hasta'), '2026-02-01');
    await applyPeriod();
    await settle();

    http.expectNone(() => true);
    expect(elementOf(fixture).querySelector('generic-callout')).not.toBeNull();
    expect(textOf(fixture)).toContain('La fecha “Desde” no puede ser posterior a “Hasta”.');
    expect(dateInput('Hasta').getAttribute('aria-invalid')).toBe('true');
    // The field error already says it: the callout stands in for the figures without
    // announcing the same sentence a second time.
    const callout = elementOf(fixture).querySelector('generic-callout');
    expect(callout?.querySelector('[role="status"], [role="alert"]')).toBeNull();
  });

  it('names the period once, on its select, not again on a wrapping group', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    const period = elementOf(fixture).querySelector('.period');
    expect(period?.getAttribute('aria-label')).toBeNull();
    expect(period?.getAttribute('role')).toBeNull();
  });

  it('has no back link of its own: the breadcrumb goes up to the catalog', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    expect(elementOf(fixture).querySelector('a.back')).toBeNull();
  });

  describe('offers pagination', () => {
    function offerRows(): string[] {
      return Array.from(elementOf(fixture).querySelectorAll('app-sales-offers-table tbody tr')).map(
        row => textOf(row),
      );
    }

    function pagerButton(label: string): HTMLButtonElement | null {
      return elementOf(fixture).querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    }

    async function renderManyOffers(): Promise<void> {
      await renderAs('PROFESSOR');
      http.expectOne(SUMMARY_URL).flush(WIRE_MANY_OFFERS);
      await settle();
    }

    it('shows only the first ten offers on the first page', async () => {
      await renderManyOffers();

      const rows = offerRows();
      expect(rows.length).toBe(10);
      expect(rows[0]).toContain('Oferta 1');
      expect(rows[9]).toContain('Oferta 10');
    });

    it('shows the next offers on the next page', async () => {
      await renderManyOffers();

      pagerButton('Página siguiente')?.click();
      await settle();

      const rows = offerRows();
      expect(rows.length).toBe(2);
      expect(rows[0]).toContain('Oferta 11');
      expect(rows[1]).toContain('Oferta 12');
    });

    it('goes back to the first page when the period changes', async () => {
      await renderManyOffers();
      pagerButton('Página siguiente')?.click();
      await settle();
      expect(offerRows()[0]).toContain('Oferta 11');

      type(dateInput('Desde'), '2026-01-01');
      await applyPeriod();
      http.expectOne(r => r.url === SUMMARY_URL).flush(WIRE_MANY_OFFERS);
      await settle();

      expect(offerRows()[0]).toContain('Oferta 1');
      expect(offerRows().length).toBe(10);
    });

    it('hides the pager when the offers fit in one page', async () => {
      await renderAs('PROFESSOR');
      http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
      await settle();

      expect(elementOf(fixture).querySelector('generic-pagination')).toBeNull();
    });
  });

  describe('offers search', () => {
    /** Eight offers: the last one, the only "Reforzado", lives on the second page. */
    const wireSearchable = {
      ...WIRE_MANY_OFFERS,
      offers: [
        ...WIRE_MANY_OFFERS.offers,
        { offer_id: 8, offer_name: 'Escudo Reforzado', units_sold: 1, coins_spent: 100 },
      ],
    };

    function offerRows(): string[] {
      return Array.from(elementOf(fixture).querySelectorAll('app-sales-offers-table tbody tr')).map(
        row => textOf(row),
      );
    }

    function search(term: string): void {
      const input = elementOf(fixture).querySelector<HTMLInputElement>(
        'app-sales-offers-table generic-search-field input',
      )!;
      input.value = term;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    async function renderSearchable(): Promise<void> {
      await renderAs('PROFESSOR');
      http.expectOne(SUMMARY_URL).flush(wireSearchable);
      await settle();
    }

    it('finds an offer that is on another page and counts only the matches', async () => {
      await renderSearchable();
      expect(textOf(fixture)).toContain('Mostrando 1–10 de 13 ofertas');

      search('Reforzado');
      await settle();

      expect(offerRows().length).toBe(1);
      expect(offerRows()[0]).toContain('Escudo Reforzado');
      expect(textOf(fixture)).not.toContain('No hubo ventas');
      expect(elementOf(fixture).querySelector('generic-pagination')).toBeNull();
    });

    it('ignores case and accents', async () => {
      await renderSearchable();

      search('REFORZÁDO');
      await settle();

      expect(offerRows().length).toBe(1);
    });

    it('goes back to the first page and pages the filtered list', async () => {
      await renderSearchable();
      elementOf(fixture)
        .querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')
        ?.click();
      await settle();
      expect(offerRows()[0]).toContain('Oferta 11');

      search('Oferta');
      await settle();

      expect(offerRows().length).toBe(10);
      expect(offerRows()[0]).toContain('Oferta 1');
      expect(textOf(fixture)).toContain('Mostrando 1–10 de 12 ofertas');
    });

    it('says nothing matches, not that there were no sales', async () => {
      await renderSearchable();

      search('inexistente');
      await settle();

      expect(textOf(fixture)).toContain('Ninguna oferta coincide con tu búsqueda.');
      expect(textOf(fixture)).not.toContain('No hubo ventas en este período.');
    });
  });
});
