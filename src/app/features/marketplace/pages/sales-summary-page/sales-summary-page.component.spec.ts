import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { SalesSummaryPageComponent } from './sales-summary-page.component';

const SUMMARY_URL = '/api/market/courses/C1/sales/summary';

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

/** Seven offers named Oferta 1..7, so the first page holds five and the second two. */
const WIRE_MANY_OFFERS = {
  ...WIRE_SUMMARY,
  offers: Array.from({ length: 7 }, (_, index) => ({
    offer_id: index + 1,
    offer_name: 'Oferta ' + (index + 1),
    units_sold: 7 - index,
    coins_spent: 100,
  })),
};

describe('SalesSummaryPageComponent', () => {
  let fixture: ComponentFixture<SalesSummaryPageComponent>;
  let http: HttpTestingController;

  async function renderAs(role: Role): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [SalesSummaryPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));
    http = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(SalesSummaryPageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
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

  function dateInput(label: string): HTMLInputElement {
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

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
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
    expect(element.querySelector('h1')?.textContent).toContain('Resumen de ventas');
    expect(textOf(element.querySelector('app-sales-summary-stats')!)).toContain(
      'Pedidos fallidos 3',
    );
    const offerRows = element.querySelectorAll('app-sales-offers-table tbody tr');
    expect(offerRows.length).toBe(2);
    expect(textOf(offerRows[0])).toContain('Escudo Arcano');
    expect(textOf(offerRows[1])).toContain('Oferta sin nombre (#2)');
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

    expect(dateInput('Desde').value).toBe('');
    expect(button('Quitar período')).toBeUndefined();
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
  });

  it('links back to the course catalog', async () => {
    await renderAs('PROFESSOR');
    http.expectOne(SUMMARY_URL).flush(WIRE_SUMMARY);
    await settle();

    const back = elementOf(fixture).querySelector<HTMLAnchorElement>('a.back');
    expect(back?.getAttribute('href')).toBe('/marketplace/manage/C1');
    expect(back?.textContent).toContain('Volver a la gestión');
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

    it('shows only the first five offers on the first page', async () => {
      await renderManyOffers();

      const rows = offerRows();
      expect(rows.length).toBe(5);
      expect(rows[0]).toContain('Oferta 1');
      expect(rows[4]).toContain('Oferta 5');
    });

    it('shows the next offers on the next page', async () => {
      await renderManyOffers();

      pagerButton('Página siguiente')?.click();
      await settle();

      const rows = offerRows();
      expect(rows.length).toBe(2);
      expect(rows[0]).toContain('Oferta 6');
      expect(rows[1]).toContain('Oferta 7');
    });

    it('goes back to the first page when the period changes', async () => {
      await renderManyOffers();
      pagerButton('Página siguiente')?.click();
      await settle();
      expect(offerRows()[0]).toContain('Oferta 6');

      type(dateInput('Desde'), '2026-01-01');
      await applyPeriod();
      http.expectOne(r => r.url === SUMMARY_URL).flush(WIRE_MANY_OFFERS);
      await settle();

      expect(offerRows()[0]).toContain('Oferta 1');
      expect(offerRows().length).toBe(5);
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
      expect(textOf(fixture)).toContain('Mostrando 1–5 de 8 ofertas');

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
      expect(offerRows()[0]).toContain('Oferta 6');

      search('Oferta');
      await settle();

      expect(offerRows().length).toBe(5);
      expect(offerRows()[0]).toContain('Oferta 1');
      expect(textOf(fixture)).toContain('Mostrando 1–5 de 7 ofertas');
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
