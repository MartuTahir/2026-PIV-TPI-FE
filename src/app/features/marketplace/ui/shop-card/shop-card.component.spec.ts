import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { ShopOffer, toShopOffer } from '../catalog-offer/shop-offer-view';
import { ItemIcon3dComponent } from '../item-icon-3d/item-icon-3d.component';
import { ShopCardComponent } from './shop-card.component';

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

const SHOP: ShopOffer = toShopOffer(spanishI18n(), OFFER, undefined);

describe('ShopCardComponent', () => {
  let fixture: ComponentFixture<ShopCardComponent>;

  function render(inputs: Record<string, unknown> = {}, shop: ShopOffer = SHOP): HTMLElement {
    fixture = TestBed.createComponent(ShopCardComponent);
    fixture.componentRef.setInput('shop', shop);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function button(root: HTMLElement): HTMLButtonElement {
    return root.querySelector<HTMLButtonElement>('.cta button')!;
  }

  function subscribeBuy(): ReturnType<typeof vi.fn> {
    const bought = vi.fn();
    fixture.componentInstance.buy.subscribe(bought);
    return bought;
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [ShopCardComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents(),
  );

  describe('item art', () => {
    function art(): ItemIcon3dComponent {
      return fixture.debugElement.query(By.directive(ItemIcon3dComponent))
        .componentInstance as ItemIcon3dComponent;
    }

    it('turns the item on the student shop card', () => {
      render();
      expect(art().animated()).toBe(true);
    });

    it('shows the staff catalog the still, face-on item, never a dark mid-turn frame', () => {
      render({ manage: true });
      expect(art().animated()).toBe(false);
    });
  });

  describe('detail link', () => {
    const LINK = ['/courses', 'c1', 'market', 'offers', '1'];

    it('links a blocked offer name to its detail page without button-link chrome', () => {
      const root = render({ detailLink: LINK }, { ...SHOP, lack: 10 });
      const link = root.querySelector<HTMLAnchorElement>('.name a');

      expect(link?.getAttribute('href')).toBe('/courses/c1/market/offers/1');
      expect(link?.classList.contains('name-link')).toBe(true);
      expect(link?.classList.contains('tpi-btn-link')).toBe(false);
    });

    it('keeps a buyable offer name as plain text', () => {
      const root = render({ detailLink: LINK });

      expect(root.querySelector('.name a')).toBeNull();
    });
  });

  describe('blocked label', () => {
    const label = (root: HTMLElement): string => button(root).textContent?.trim() ?? '';

    it('says "Comprar" and stays active when nothing blocks the offer', () => {
      const root = render();

      expect(label(root)).toBe('Comprar');
      expect(button(root).disabled).toBe(false);
      expect(root.classList).toContain('can-buy');
      expect(button(root).getAttribute('aria-label')).toBe('Comprar Escudo protector');
    });

    it('names the missing coins: "Saldo insuficiente" and the amount in the notes', () => {
      const root = render({}, { ...SHOP, lack: 1250 });

      expect(label(root)).toBe('Saldo insuficiente');
      expect(button(root).disabled).toBe(true);
      expect(root.querySelector('.lack')?.textContent?.trim()).toBe('Te faltan 1.250 monedas');
      expect(button(root).getAttribute('aria-label')).toBe('Escudo protector: Saldo insuficiente');
      expect(root.classList).not.toContain('can-buy');
    });

    it('uses the singular for exactly one coin', () => {
      const root = render({}, { ...SHOP, lack: 1 });

      expect(root.querySelector('.lack')?.textContent?.trim()).toBe('Te falta 1 moneda');
    });

    it('puts the lives cap before the missing coins and hides the missing-coins note (A19)', () => {
      const maxed = render({ maxLivesReached: true }, { ...SHOP, lack: 10 });
      expect(label(maxed)).toBe('Máximo de vidas');
      expect(maxed.querySelector('.notes')?.textContent).toContain(
        'Ya tenés el máximo de vidas de este curso',
      );
      expect(maxed.querySelector('.lack')).toBeNull();

      const room = render({ livesRoom: 2 }, { ...SHOP, lack: 10 });
      expect(label(room)).toBe('Máximo de vidas');
      expect(room.querySelector('.lack')).toBeNull();
    });

    it('explains the lives cap in the notes', () => {
      const reached = render({ maxLivesReached: true });
      expect(reached.querySelector('.notes')?.textContent).toContain(
        'Ya tenés el máximo de vidas de este curso',
      );
      expect(render({ livesRoom: 1 }).querySelector('.notes')?.textContent).toContain(
        'Solo te falta 1 vida para el máximo',
      );
      expect(render({ livesRoom: 3 }).querySelector('.notes')?.textContent).toContain(
        'Solo te faltan 3 vidas para el máximo',
      );
    });

    it('puts "No disponible" before the lives cap', () => {
      const root = render({ maxLivesReached: true }, { ...SHOP, unavailable: true });

      expect(label(root)).toBe('No disponible');
    });

    it('puts "Agotada" before everything else, and hides the missing coins', () => {
      const root = render(
        { maxLivesReached: true },
        { ...SHOP, soldOut: true, unavailable: true, lack: 10 },
      );

      expect(label(root)).toBe('Agotada');
      expect(root.querySelector('.lack')).toBeNull();
    });

    it('puts a closed course before every other reason', () => {
      const root = render({ courseClosed: true }, { ...SHOP, soldOut: true });

      expect(label(root)).toBe('Curso cerrado');
      expect(button(root).disabled).toBe(true);
    });
  });

  describe('buying', () => {
    it('emits buy from a click anywhere on the card', () => {
      const root = render();
      const bought = subscribeBuy();

      root.querySelector<HTMLElement>('.name')!.click();

      expect(bought).toHaveBeenCalledTimes(1);
    });

    it('emits buy once from the button, which Enter and Space click', () => {
      const root = render();
      const bought = subscribeBuy();

      button(root).click();

      expect(bought).toHaveBeenCalledTimes(1);
    });

    it('emits nothing while the offer is blocked', () => {
      const root = render({}, { ...SHOP, lack: 5 });
      const bought = subscribeBuy();

      root.click();
      root.querySelector<HTMLElement>('.name')!.click();
      button(root).click();

      expect(bought).not.toHaveBeenCalled();
    });

    it('emits nothing for a closed course', () => {
      const root = render({ courseClosed: true });
      const bought = subscribeBuy();

      root.click();

      expect(bought).not.toHaveBeenCalled();
    });
  });

  describe('content', () => {
    it('shows the effect, the price grouped by thousands and the publication expiry', () => {
      const shop: ShopOffer = {
        ...SHOP,
        view: {
          ...SHOP.view,
          price: 2000000,
          effect: 'Absorbe 2 fallos',
          publicationExpiry: 'Disponible hasta 01/12/2026',
        },
      };
      const root = render({}, shop);

      expect(root.querySelector('.effect')?.textContent).toBe('Absorbe 2 fallos');
      expect(root.querySelector('.price .tpi-num')?.textContent).toBe('2.000.000');
      expect(root.querySelector('.expiry')?.textContent?.trim()).toBe(
        'Disponible hasta 01/12/2026',
      );
    });

    it('leaves the effect and the expiry out when the offer has none', () => {
      const root = render();

      expect(root.querySelector('.effect')).toBeNull();
      expect(root.querySelector('.expiry')).toBeNull();
    });

    it('marks an urgent stock line', () => {
      const root = render(
        {},
        {
          ...SHOP,
          soldOut: true,
          view: { ...SHOP.view, stock: { text: 'Agotada', urgent: true } },
        },
      );

      expect(root.querySelector('.notes .urgent')?.textContent).toBe('Agotada');
    });
  });
});
