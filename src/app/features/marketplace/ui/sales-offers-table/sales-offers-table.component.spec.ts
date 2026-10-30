import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { textOf } from '../../../../testing/dom.testing';
import { SalesSummaryOffer } from '../../data-access/sales-summary.models';
import { SalesOffersTableComponent } from './sales-offers-table.component';

describe('SalesOffersTableComponent', () => {
  let fixture: ComponentFixture<SalesOffersTableComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SalesOffersTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(SalesOffersTableComponent);
  });

  function render(offers: SalesSummaryOffer[], total = offers.length, pageSize = 5): HTMLElement {
    fixture.componentRef.setInput('offers', offers);
    fixture.componentRef.setInput('total', total);
    fixture.componentRef.setInput('pageSize', pageSize);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('labels the section and the column headers', () => {
    const element = render([]);

    expect(element.querySelector('h4')?.textContent).toContain('Ventas por oferta');
    expect(element.querySelector('section')?.getAttribute('aria-labelledby')).toBe(
      element.querySelector('h4')?.id,
    );
    const headers = Array.from(element.querySelectorAll('th')).map(th => th.textContent?.trim());
    expect(headers).toEqual(['Oferta', 'Unidades vendidas', 'Monedas gastadas']);
  });

  it('renders one row per offer in the given order', () => {
    const element = render([
      { offerId: 1, offerName: 'Escudo Arcano', unitsSold: 6, coinsSpent: 2100 },
      { offerId: 2, offerName: 'Poción', unitsSold: 1, coinsSpent: 50 },
    ]);

    const rows = Array.from(element.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(2);
    expect(textOf(rows[0])).toContain('Escudo Arcano');
    expect(textOf(rows[0])).toContain('6');
    expect(textOf(rows[0])).toContain('2.100');
    expect(textOf(rows[1])).toContain('Poción');
  });

  it('falls back to a generic label without the id when the offers have no name', () => {
    const element = render([
      { offerId: 9, offerName: null, unitsSold: 2, coinsSpent: 80 },
      { offerId: 10, offerName: null, unitsSold: 5, coinsSpent: 120 },
    ]);

    const rows = Array.from(element.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(2);
    expect(textOf(rows[0])).toContain('Oferta sin nombre');
    expect(textOf(rows[1])).toContain('Oferta sin nombre');
    expect(textOf(element)).not.toContain('#9');
    expect(textOf(element)).not.toContain('#10');
  });

  it('shows the Spanish name of the item type when the backend names the offer after it', () => {
    const element = render([{ offerId: 3, offerName: 'BOOST_XP', unitsSold: 1, coinsSpent: 40 }]);

    expect(textOf(element)).toContain('Potenciador de XP');
    expect(textOf(element)).not.toContain('BOOST_XP');
  });

  it('shows the empty message when there are no sales', () => {
    const element = render([]);

    expect(textOf(element)).toContain('No hubo ventas en este período.');
  });

  describe('pager', () => {
    const pageOfFive: SalesSummaryOffer[] = Array.from({ length: 5 }, (_, index) => ({
      offerId: index,
      offerName: 'Oferta ' + index,
      unitsSold: 1,
      coinsSpent: 10,
    }));

    function pager(element: HTMLElement): HTMLElement | null {
      return element.querySelector('generic-pagination');
    }

    it('is hidden when the offers fit in one page', () => {
      expect(pager(render(pageOfFive, 5))).toBeNull();
      expect(pager(render([], 0))).toBeNull();
    });

    it('is a labelled, keyboard-reachable navigation when there are more pages', () => {
      const element = render(pageOfFive, 12);

      expect(textOf(element)).toContain('Mostrando 1–5 de 12 ofertas');
      expect(element.querySelector('nav')?.getAttribute('aria-label')).toBe(
        'Paginación de ofertas',
      );
      const next = element.querySelector<HTMLButtonElement>(
        'button[aria-label="Página siguiente"]',
      );
      expect(next?.disabled).toBe(false);
      expect(next?.tabIndex).not.toBe(-1);
    });

    it('asks for the next page, zero-based, when the next button is used', () => {
      const element = render(pageOfFive, 12);
      const requested: number[] = [];
      fixture.componentInstance.pageChange.subscribe(page => requested.push(page));

      element.querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')?.click();

      expect(requested).toEqual([1]);
    });
  });
  it('announces how many offers match the search', () => {
    const offerOf = (id: number): SalesSummaryOffer => ({
      offerId: id,
      offerName: `Oferta ${id}`,
      unitsSold: 1,
      coinsSpent: 10,
    });
    let element = render([offerOf(1)], 1);
    expect(element.querySelector('[role="status"]')?.textContent?.trim()).toBe('1 oferta');

    element = render([offerOf(1), offerOf(2)], 7);
    expect(element.querySelector('[role="status"]')?.textContent?.trim()).toBe('7 ofertas');
  });
});
