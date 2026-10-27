import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { CatalogOfferView } from '../catalog-offer/catalog-offer-view';
import { toShopOffer } from '../catalog-offer/shop-offer-view';
import { ShopOfferCardComponent } from './shop-offer-card.component';

const OFFER: MarketplaceOffer = {
  id: 1,
  courseId: 'COURSE_PROG4_2026',
  templateId: 'tpl-shield-base',
  itemType: 'SHIELD',
  name: 'Escudo protector',
  coinPrice: 350,
  limitedStock: true,
  availableStock: 4,
  active: true,
  status: 'ACTIVE',
};

const i18n = spanishI18n();
const VIEW: CatalogOfferView = toShopOffer(i18n, OFFER, undefined).view;
const UNLIMITED: CatalogOfferView = { ...VIEW, stock: { text: '', urgent: false } };

describe('ShopOfferCardComponent', () => {
  let fixture: ComponentFixture<ShopOfferCardComponent>;

  function render(inputs: Record<string, unknown> = {}, offer = VIEW): HTMLElement {
    fixture = TestBed.createComponent(ShopOfferCardComponent);
    fixture.componentRef.setInput('offer', offer);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function buyButton(root: HTMLElement): HTMLButtonElement {
    return root.querySelector<HTMLButtonElement>('.tpi-offer-cta button')!;
  }

  function notes(root: HTMLElement): string {
    return Array.from(root.querySelectorAll('.card-notes .info'))
      .map(note => note.textContent?.replace(/\s+/g, ' ').trim())
      .join(' ');
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [ShopOfferCardComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents(),
  );

  describe('offer name', () => {
    const DETAIL = ['/marketplace/course', 'COURSE_PROG4_2026', 'offers', 1];

    function detailLink(root: HTMLElement): HTMLAnchorElement | null {
      return root.querySelector<HTMLAnchorElement>('.tpi-offer-name a');
    }

    function openBuy(root: HTMLElement): HTMLButtonElement | null {
      return root.querySelector<HTMLButtonElement>('.tpi-offer-name button.open-buy');
    }

    it('opens the purchase from the name of an offer that can be bought', () => {
      const root = render({ compact: true, detailLink: DETAIL });
      const bought = vi.fn();
      fixture.componentInstance.buy.subscribe(bought);

      const name = openBuy(root);
      expect(name?.textContent?.trim()).toBe('Escudo protector');
      // The name of the control starts with what it does and keeps the visible offer name.
      expect(name?.getAttribute('aria-label')).toContain('Escudo protector');
      expect(detailLink(root)).toBeNull();
      name?.click();
      expect(bought).toHaveBeenCalledTimes(1);
    });

    it('links the name to the detail page when the offer cannot be bought', () => {
      const root = render({ view: 'list', soldOut: true, detailLink: DETAIL });

      expect(openBuy(root)).toBeNull();
      expect(detailLink(root)?.getAttribute('href')).toBe(
        '/marketplace/course/COURSE_PROG4_2026/offers/1',
      );
      expect(detailLink(root)?.classList).toContain('tpi-linkbtn');
    });

    it('links the name to the detail page while the coins do not reach', () => {
      const root = render({ compact: true, lack: 50, detailLink: DETAIL });

      expect(openBuy(root)).toBeNull();
      expect(detailLink(root)).not.toBeNull();
    });

    it('shows the name as plain text when it can neither be bought nor opened', () => {
      const root = render({ compact: true, soldOut: true });

      expect(detailLink(root)).toBeNull();
      expect(openBuy(root)).toBeNull();
      expect(root.querySelector('.tpi-offer-name')?.textContent?.trim()).toBe('Escudo protector');
    });
  });

  describe('buy button', () => {
    it('is enabled and named after the offer when the coins reach', () => {
      const button = buyButton(render({ compact: true }));

      expect(button.textContent?.trim()).toBe('Comprar');
      expect(button.disabled).toBe(false);
      expect(button.getAttribute('aria-label')).toBe('Comprar Escudo protector');
    });

    it('tells the parent to buy', () => {
      const bought = vi.fn();
      const root = render({ compact: true });
      fixture.componentInstance.buy.subscribe(bought);

      buyButton(root).click();

      expect(bought).toHaveBeenCalledTimes(1);
    });

    it('stays in place, disabled, with the coins missing as the reason', () => {
      const root = render({ compact: true, lack: 50 });

      expect(buyButton(root).disabled).toBe(true);
      expect(buyButton(root).getAttribute('aria-label')).toBe(
        'Comprar Escudo protector, te faltan 50 monedas',
      );
      expect(notes(root)).toContain('Te faltan 50 monedas');
    });

    it('says "Te falta 1 moneda" in singular', () => {
      expect(notes(render({ compact: true, lack: 1 }))).toContain('Te falta 1 moneda');
    });

    it('does not buy while disabled', () => {
      const bought = vi.fn();
      const root = render({ compact: true, lack: 50 });
      fixture.componentInstance.buy.subscribe(bought);

      buyButton(root).click();

      expect(bought).not.toHaveBeenCalled();
    });

    it.each([
      ['soldOut', 'Agotada', true],
      ['unavailable', 'No disponible', true],
      ['courseClosed', 'Curso cerrado', true],
      ['maxLivesReached', 'Máximo de vidas', true],
      ['livesRoom', 'Supera el máximo', 2],
    ])(
      'is a disabled "%s" label that never buys, whatever the coins say',
      (input, label, value) => {
        const bought = vi.fn();
        const root = render({ compact: true, lack: 50, [input]: value });
        fixture.componentInstance.buy.subscribe(bought);

        buyButton(root).click();

        expect(buyButton(root).textContent?.trim()).toBe(label);
        expect(buyButton(root).disabled).toBe(true);
        expect(notes(root)).not.toContain('Te faltan');
        expect(bought).not.toHaveBeenCalled();
      },
    );
  });

  describe('notes', () => {
    it('shows max lives notice when maxLivesReached is true', () => {
      const root = render({ compact: true, maxLivesReached: true });
      expect(notes(root)).toBe('Ya tenés el máximo de vidas de este curso');
    });

    it('says how many lives are left to the maximum when the offer grants more', () => {
      expect(notes(render({ compact: true, livesRoom: 1 }))).toBe(
        'Solo te falta 1 vida para el máximo',
      );
      expect(notes(render({ compact: true, livesRoom: 2 }))).toBe(
        'Solo te faltan 2 vidas para el máximo',
      );
    });

    it('shows the stock when it is limited', () => {
      expect(notes(render({ compact: true }))).toBe('4 disponibles');
    });

    it('hides the stock line when its text is empty (unlimited)', () => {
      const root = render({ compact: true }, UNLIMITED);

      expect(root.querySelector('.card-notes .info')).toBeNull();
      expect(root.querySelector('.card-notes')).toBeNull();
    });

    it('keeps the publication expiry in the footer when the stock says nothing', () => {
      const root = render(
        { compact: true },
        { ...UNLIMITED, publicationExpiry: 'Disponible hasta 30/11/2026' },
      );

      expect(notes(root)).toBe('');
      expect(root.querySelector('.bottom .expiry')?.textContent?.trim()).toBe(
        'Disponible hasta 30/11/2026',
      );
    });

    it('shows the deal deadline alongside stock only within 24 hours', () => {
      const soon = render({ compact: true, discount: { was: 500, endsInHours: 24 } });
      expect(notes(soon)).toBe('4 disponibles Termina en 24 h');

      const later = render({ compact: true, discount: { was: 500, endsInHours: 25 } });
      expect(notes(later)).toBe('4 disponibles');
    });

    it('shows the deadline and the coins missing together', () => {
      const root = render({ compact: true, lack: 50, discount: { was: 500, endsInHours: 3 } });

      expect(notes(root)).toBe('4 disponibles Termina en 3 h Te faltan 50 monedas');
    });
  });

  describe('discount', () => {
    it('is absent by default: no badge, no old price', () => {
      const root = render({ compact: true });

      expect(root.querySelector('.art-deal')).toBeNull();
      expect(root.querySelector('del')).toBeNull();
    });

    it('labels the optional information and strikes the old price', () => {
      const root = render({ compact: true, discount: { was: 700, endsInHours: 48 } });

      expect(root.querySelector('.card-deal')?.textContent?.trim()).toBe('-50%');
      expect(root.querySelector('del')?.textContent?.trim()).toBe('700');
    });
  });

  describe('list states', () => {
    it.each([
      [{}, 'Disponible', false],
      [{ soldOut: true, lack: 50 }, 'Agotada', true],
      [{ discount: { was: 700, endsInHours: 48 } }, '50% OFF', false],
      [{ lack: 913240 }, 'Te faltan 913.240 monedas', true],
      [{ lack: 26, discount: { was: 700, endsInHours: 3 } }, 'Te faltan 26 monedas', true],
    ])(
      'groups optional states and preserves purchase restrictions: %j',
      (inputs, text, disabled) => {
        const root = render({ view: 'list', ...inputs });
        const state = root.querySelector('.row-status')?.textContent?.replace(/\s+/g, ' ').trim();
        expect(root.textContent?.replace(/\s+/g, ' ')).toContain(text);
        if (!('soldOut' in inputs)) expect(state).toContain(text);
        expect(state).toContain('4 disponibles');
        expect(buyButton(root).disabled).toBe(disabled);
        expect(root.querySelector('.bottom .lack')).toBeNull();
        if ('discount' in inputs) {
          expect(state).toContain('50% OFF');
          expect(root.querySelector('del')?.textContent?.trim()).toBe('700');
        }
      },
    );

    it.each([
      [{ maxLivesReached: true }, 'Ya tenés el máximo de vidas de este curso', 'Máximo de vidas'],
      [{ livesRoom: 1 }, 'Solo te falta 1 vida para el máximo', 'Supera el máximo'],
    ])('says why the lives cap blocks the row: %j', (inputs, reason, label) => {
      const root = render({ view: 'list', ...inputs });
      const state = root.querySelector('.row-status')?.textContent?.replace(/\s+/g, ' ').trim();

      expect(state).toContain(reason);
      expect(state).not.toContain('Disponible');
      expect(buyButton(root).textContent?.trim()).toBe(label);
      expect(buyButton(root).disabled).toBe(true);
    });

    it('keeps the full long name accessible and the expiry beside the price', () => {
      const name = 'Escudo protector con un nombre extraordinariamente largo '.repeat(2);
      const root = render(
        { view: 'list' },
        { ...VIEW, name, publicationExpiry: 'Disponible hasta 30/11/2026' },
      );
      expect(root.querySelector('.tpi-offer-name')?.getAttribute('title')).toBe(name);
      expect(root.querySelector('.bottom .expiry')?.textContent).toContain('30/11/2026');
      expect(root.querySelector('.expiry generic-icon')).not.toBeNull();
    });
  });

  describe('views', () => {
    it('shows the type as a small chip above the name in the compact card', () => {
      const root = render({ compact: true });

      expect(root.querySelector('generic-badge.type')?.textContent?.trim()).toBe('Escudo');
      expect(root.querySelector('.tpi-offer-meta')).toBeNull();
      expect(root.querySelector('.is-compact')).not.toBeNull();
    });

    it('shows the type chip and its own coins-missing line when not compact', () => {
      const root = render({ lack: 50 });

      expect(root.querySelector('.tpi-offer-meta')?.textContent?.trim()).toBe('Escudo');
      expect(root.querySelector('p.lack')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        'Te faltan 50 monedas',
      );
      expect(root.querySelector('.is-compact')).toBeNull();
    });

    it('draws a row in the list view even when compact is asked', () => {
      const root = render({ view: 'list', compact: true });

      expect(root.querySelector('.is-row')).not.toBeNull();
      expect(root.querySelector('.is-compact')).toBeNull();
      expect(root.querySelector('.tpi-offer-meta')).not.toBeNull();
    });
  });
});
