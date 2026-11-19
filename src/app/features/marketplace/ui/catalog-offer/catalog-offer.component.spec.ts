import { DEFAULT_SYSTEM_SETTINGS } from '../../../../core/config/system-settings/system-settings.models';
import { SystemSettingsService } from '../../../../core/config/system-settings/system-settings.service';
import {
  SystemSettingsStub,
  createSystemSettingsStub,
} from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { spanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { OfferPublicationState } from '../../data-access/offer-publication';
import { CatalogOfferComponent } from './catalog-offer.component';
import { toCatalogOfferView } from './catalog-offer-view';
import { ShopOffer, toShopOffer } from './shop-offer-view';

const OFFER: CourseCatalogManageOffer = {
  id: 7,
  courseId: 'C1',
  templateId: 'shield',
  itemType: 'SHIELD',
  customName: 'Escudo Arcano',
  coinPrice: 350,
  totalStock: 10,
  availableStock: 4,
  unitsSold: 6,
  icon: { shape: 1, variant: 'default' },
  active: true,
  configuration: {
    itemType: 'SHIELD',
    charges: 2,
    applicableChallenges: 'ALL',
    usableInExams: true,
  },
  effectSummary: 'Absorbe un fallo.',
};

const i18n = spanishI18n();
const format = { date: (): string => '30/11/2026' };

describe('CatalogOfferComponent', () => {
  let fixture: ComponentFixture<CatalogOfferComponent>;

  function render(
    state: OfferPublicationState = 'ACTIVE',
    inputs: Record<string, unknown> = {},
  ): HTMLElement {
    fixture = TestBed.createComponent(CatalogOfferComponent);
    fixture.componentRef.setInput('offer', toCatalogOfferView(i18n, OFFER, state));
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function button(root: HTMLElement, label: string): HTMLButtonElement | undefined {
    return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(candidate =>
      candidate.textContent?.trim().startsWith(label),
    );
  }

  /** Renders the offer with another price, as the professor's catalog draws it. */
  function renderPriced(coinPrice: number, view: 'cards' | 'list'): HTMLElement {
    fixture = TestBed.createComponent(CatalogOfferComponent);
    fixture.componentRef.setInput(
      'offer',
      toCatalogOfferView(i18n, { ...OFFER, coinPrice }, 'ACTIVE'),
    );
    fixture.componentRef.setInput('view', view);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  let settings: SystemSettingsStub;

  beforeEach(() => {
    settings = createSystemSettingsStub();
    return TestBed.configureTestingModule({
      imports: [CatalogOfferComponent],
      providers: [provideSpanishI18n(), { provide: SystemSettingsService, useValue: settings }],
    }).compileComponents();
  });

  describe('price grouping', () => {
    it('groups the thousands of the price in the cards view', () => {
      const root = renderPriced(5000, 'cards');

      expect(root.querySelector('app-shop-card .price')?.textContent).toContain('5.000');
    });

    it('groups the thousands of the price in the list view', () => {
      const root = renderPriced(5000, 'list');

      expect(root.querySelector('.row .price')?.textContent).toContain('5.000');
    });

    it('leaves a price under one thousand as it is', () => {
      expect(renderPriced(300, 'list').querySelector('.row .price')?.textContent).toContain('300');
    });

    it('follows the number locale of the system settings', () => {
      settings.settings.set({ ...DEFAULT_SYSTEM_SETTINGS, numberLocale: 'en-US' });

      expect(renderPriced(5000, 'list').querySelector('.row .price')?.textContent).toContain(
        '5,000',
      );
    });
  });

  describe('cards view (professor)', () => {
    it('draws the same shop card as the student, with the offer facts', () => {
      // GIVEN / WHEN
      const root = render();

      // THEN
      expect(root.querySelector('app-shop-card')).not.toBeNull();
      expect(root.querySelector('generic-card .mc')).toBeNull();
      const text = root.textContent ?? '';
      expect(text).toContain('Escudo Arcano');
      expect(text).toContain('Escudo');
      expect(text).toContain('Absorbe un fallo.');
      expect(text).toContain('350');
      expect(text).toContain('4 de 10 disponibles');
      expect(text).toContain('6 vendidas');
      expect(text).toContain('Activa');
    });

    it('sells nothing: no buy button and a click on the card does nothing', () => {
      // GIVEN
      const root = render();
      const bought: number[] = [];
      fixture.componentInstance.buy.subscribe(id => bought.push(id));

      // WHEN
      root.querySelector<HTMLElement>('app-shop-card')?.click();

      // THEN
      expect(button(root, 'Comprar')).toBeUndefined();
      expect(root.querySelector('app-shop-card.can-buy')).toBeNull();
      expect(bought).toEqual([]);
    });

    it('puts the price and the actions together in the footer', () => {
      // GIVEN / WHEN
      const foot = render().querySelector('app-shop-card .bottom');

      // THEN
      expect(foot?.querySelector('.price')?.textContent).toContain('350');
      expect(foot?.querySelector('.cta')?.textContent).toContain('Pausar');
      expect(foot?.querySelector('.cta')?.textContent).toContain('Editar');
    });

    it('clamps a long name to two lines and shows it whole only on the title', () => {
      // GIVEN
      const name = 'W'.repeat(150);
      fixture = TestBed.createComponent(CatalogOfferComponent);
      fixture.componentRef.setInput('offer', {
        ...toCatalogOfferView(i18n, OFFER, 'ACTIVE'),
        name,
      });

      // WHEN
      fixture.detectChanges();

      // THEN
      const root = fixture.nativeElement as HTMLElement;
      const title = root.querySelector<HTMLElement>('app-shop-card .name');
      if (!title) throw new Error('No offer name');
      expect(title.tagName).toBe('H3');
      expect(title.textContent?.trim()).toBe(name);
      expect(title.getAttribute('title')).toBe(name);
      expect(root.hasAttribute('title')).toBe(false);
      const style = getComputedStyle(title);
      expect(style.overflowWrap).toBe('anywhere');
      expect(style.overflow).toBe('hidden');
      expect(style.getPropertyValue('-webkit-line-clamp')).toBe('2');
    });

    it('tells the status in text, never by colour alone', () => {
      for (const [state, label] of [
        ['ACTIVE', 'Activa'],
        ['INACTIVE', 'Pausada'],
        ['EXPIRED', 'Vencida'],
      ] as const) {
        const status = render(state).querySelectorAll('app-shop-card .badges generic-badge')[1];

        expect(status?.textContent?.trim()).toBe(label);
      }
    });

    it('greys the card of an offer that is not on sale', () => {
      expect(render('ACTIVE').querySelector('app-shop-card.is-off')).toBeNull();
      expect(render('INACTIVE').querySelector('app-shop-card.is-off')).not.toBeNull();
    });

    it('keeps the title tooltip in step with a renamed offer', () => {
      // GIVEN
      render();

      // WHEN
      fixture.componentRef.setInput('offer', {
        ...toCatalogOfferView(i18n, OFFER, 'ACTIVE'),
        name: 'Escudo renombrado',
      });
      fixture.detectChanges();

      // THEN
      const title = (fixture.nativeElement as HTMLElement).querySelector('app-shop-card .name');
      expect(title?.getAttribute('title')).toBe('Escudo renombrado');
    });

    it('shows the publication expiry when the offer has one', () => {
      // GIVEN / WHEN
      fixture = TestBed.createComponent(CatalogOfferComponent);
      fixture.componentRef.setInput('offer', {
        ...toCatalogOfferView(i18n, OFFER, 'ACTIVE'),
        publicationExpiry: 'Disponible hasta 30/11/2026',
      });
      fixture.detectChanges();

      // THEN
      const expiry = (fixture.nativeElement as HTMLElement).querySelector('app-shop-card .expiry');
      expect(expiry?.textContent).toContain('Disponible hasta 30/11/2026');
    });
  });

  describe('list view', () => {
    it('lets a long unbroken name wrap inside the row', () => {
      const name = 'W'.repeat(150);
      fixture = TestBed.createComponent(CatalogOfferComponent);
      fixture.componentRef.setInput('offer', {
        ...toCatalogOfferView(i18n, OFFER, 'ACTIVE'),
        name,
      });
      fixture.componentRef.setInput('view', 'list');
      fixture.detectChanges();
      const heading = (fixture.nativeElement as HTMLElement).querySelector('.name');
      if (!heading) throw new Error('No offer name');

      expect(heading.textContent?.trim()).toBe(name);
      expect(getComputedStyle(heading).overflowWrap).toBe('anywhere');
      expect(getComputedStyle(heading).whiteSpace).not.toBe('nowrap');
    });

    it('titles only the card heading, not the row heading', () => {
      const root = render('ACTIVE', { view: 'list' });

      expect(root.querySelector('.row .tpi-offer-name')?.hasAttribute('title')).toBe(false);

      fixture.componentRef.setInput('view', 'cards');
      fixture.detectChanges();
      expect(root.querySelector('app-shop-card .name')?.getAttribute('title')).toBe(
        'Escudo Arcano',
      );
    });

    it('draws one compact row with the same content', () => {
      const root = render('ACTIVE', { view: 'list' });

      expect(root.querySelector('app-market-item-card')).toBeNull();
      expect(root.querySelector('.row')).not.toBeNull();
      const text = root.textContent ?? '';
      expect(text).toContain('Escudo Arcano');
      expect(text).toContain('Absorbe un fallo.');
      expect(text).toContain('350');
      expect(text).toContain('4 de 10 disponibles');
      expect(text).toContain('6 vendidas');
      expect(text).toContain('Pausar');
    });

    it('introduces price, stock and sales for screen readers', () => {
      const root = render('ACTIVE', { view: 'list' });
      const terms = Array.from(root.querySelectorAll('.row dt')).map(dt => dt.textContent?.trim());

      expect(terms).toEqual(['Precio', 'Stock', 'Ventas']);
    });

    it('draws no expiry row in the management row', () => {
      const root = render('ACTIVE', { view: 'list' });

      expect(root.querySelectorAll('.row dd').length).toBe(3);
      expect(root.querySelector('.row .validity')).toBeNull();
    });
  });

  describe('shop mode', () => {
    const SHOP = toShopOffer(
      i18n,
      {
        id: 7,
        courseId: 'C1',
        templateId: 'shield',
        itemType: 'SHIELD',
        name: 'Escudo Arcano',
        coinPrice: 350,
        limitedStock: true,
        totalStock: 10,
        availableStock: 4,
        configuration: { charges: 2, effectSummary: 'Absorbe un fallo.' },
      },
      1000,
    );

    function renderShop(
      view: 'cards' | 'list',
      overrides: Partial<ShopOffer> = {},
      inputs: Record<string, unknown> = {},
    ): HTMLElement {
      const shop = { ...SHOP, ...overrides };
      fixture = TestBed.createComponent(CatalogOfferComponent);
      fixture.componentRef.setInput('offer', shop.view);
      fixture.componentRef.setInput('mode', 'shop');
      fixture.componentRef.setInput('view', view);
      fixture.componentRef.setInput('soldOut', shop.soldOut);
      fixture.componentRef.setInput('unavailable', shop.unavailable);
      fixture.componentRef.setInput('lack', shop.lack);
      for (const [name, value] of Object.entries(inputs)) {
        fixture.componentRef.setInput(name, value);
      }
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('shows the publication expiry in the shop row when the offer has one', () => {
      const expiring = toShopOffer(
        i18n,
        {
          id: 8,
          courseId: 'C1',
          templateId: 'shield',
          itemType: 'SHIELD',
          name: 'Escudo Arcano',
          coinPrice: 350,
          limitedStock: false,
          configuration: { charges: 2, effectSummary: 'Absorbe un fallo.' },
          publicationExpiresAt: '2026-11-30T23:59:59Z',
        },
        1000,
        format,
      );

      const text = renderShop('list', expiring).textContent ?? '';

      expect(text).toContain('Disponible hasta 30/11/2026');
    });

    for (const view of ['cards', 'list'] as const) {
      describe(`in the ${view} view`, () => {
        it('shows the type, name, effect, price and stock, and no professor facts', () => {
          const root = renderShop(view);
          const text = root.textContent ?? '';

          expect(text).toContain('Escudo Arcano');
          expect(text).toContain('Escudo');
          expect(text).toContain('Absorbe un fallo.');
          expect(text).toContain('350');
          expect(text).toContain('4 de 10 disponibles');
          expect(text).not.toContain('vendidas');
          expect(text).not.toContain('Activa');
          expect(text).not.toContain('Pausada');
        });

        it('buys through "Comprar", named after its offer, and emits the offer id', () => {
          const root = renderShop(view);
          const bought: number[] = [];
          fixture.componentInstance.buy.subscribe(id => bought.push(id));

          const buy = button(root, 'Comprar');
          expect(buy?.getAttribute('aria-label')).toBe('Comprar Escudo Arcano');
          expect(buy?.disabled).toBe(false);
          buy?.click();

          expect(bought).toEqual([7]);
          expect(root.querySelectorAll('button').length).toBe(1);
        });

        it('offers a disabled "Agotada" instead of buying when it is sold out', () => {
          const root = renderShop(view, { soldOut: true });
          const bought: number[] = [];
          fixture.componentInstance.buy.subscribe(id => bought.push(id));

          const sold = button(root, 'Agotada');
          expect(sold?.disabled).toBe(true);
          expect(button(root, 'Comprar')).toBeUndefined();
          sold?.click();
          expect(bought).toEqual([]);
        });

        it('says how many coins are missing and disables "Comprar"', () => {
          const root = renderShop(view, { lack: 250 });

          expect(root.textContent).toContain('Te faltan 250 monedas');
          expect(button(root, 'Comprar')?.disabled).toBe(true);
        });

        it('offers a disabled "No disponible" for an unavailable offer, never buying', () => {
          const root = renderShop(view, { unavailable: true });
          const bought: number[] = [];
          fixture.componentInstance.buy.subscribe(id => bought.push(id));

          const disabled = button(root, 'No disponible');
          expect(disabled?.disabled).toBe(true);
          expect(button(root, 'Comprar')).toBeUndefined();
          expect(root.textContent).not.toContain('Te falta');
          disabled?.click();
          expect(bought).toEqual([]);
        });

        it('explains in the name of the disabled "Comprar" why it is disabled', () => {
          const root = renderShop(view, { lack: 250 });

          expect(button(root, 'Comprar')?.getAttribute('aria-label')).toBe(
            'Comprar Escudo Arcano, te faltan 250 monedas',
          );
        });

        it('says "moneda" when one coin is missing', () => {
          expect(renderShop(view, { lack: 1 }).textContent).toContain('Te falta 1 moneda');
        });

        it('shows "Curso cerrado" disabled when the course is closed', () => {
          const root = renderShop(view, {}, { courseClosed: true });

          expect(button(root, 'Curso cerrado')?.disabled).toBe(true);
          expect(button(root, 'Comprar')).toBeUndefined();
        });
      });
    }

    it('introduces its only fact as "Stock" for screen readers, not "Dato"', () => {
      const terms = Array.from(renderShop('cards').querySelectorAll('dt')).map(dt =>
        dt.textContent?.trim(),
      );

      expect(terms).toEqual(['Precio', 'Stock']);
    });

    it('lays the list row out with fixed tracks and no sold column', () => {
      const root = renderShop('list');

      expect(root.querySelector('.row.is-shop')).not.toBeNull();
      expect(root.querySelectorAll('.row .facts dd').length).toBe(2);
    });
  });

  for (const view of ['cards', 'list'] as const) {
    describe(`actions in the ${view} view`, () => {
      it('pauses an active offer and activates a paused one', () => {
        expect(button(render('ACTIVE', { view }), 'Pausar')).toBeDefined();
        expect(button(render('INACTIVE', { view }), 'Activar')).toBeDefined();
      });

      it('emits the offer id on toggle and edit', () => {
        const root = render('ACTIVE', { view });
        const toggled: number[] = [];
        const edited: number[] = [];
        fixture.componentInstance.toggleActive.subscribe(id => toggled.push(id));
        fixture.componentInstance.edit.subscribe(id => edited.push(id));

        button(root, 'Pausar')?.click();
        button(root, 'Editar')?.click();

        expect(toggled).toEqual([7]);
        expect(edited).toEqual([7]);
      });

      it('offers no activation for an expired offer, only editing', () => {
        const root = render('EXPIRED', { view });

        expect(button(root, 'Activar')).toBeUndefined();
        expect(button(root, 'Pausar')).toBeUndefined();
        expect(button(root, 'Editar')).toBeDefined();
        expect(root.textContent).toContain('Vencida');
      });

      it('names every action after its offer, so identical labels stay tellable apart', () => {
        const root = render('ACTIVE', { view });
        const names = Array.from(root.querySelectorAll('button')).map(candidate =>
          candidate.getAttribute('aria-label'),
        );

        expect(names).toEqual(['Pausar Escudo Arcano', 'Editar Escudo Arcano']);
        expect(button(root, 'Pausar')).toBeDefined();

        const paused = render('INACTIVE', { view });
        expect(
          Array.from(paused.querySelectorAll('button')).map(candidate =>
            candidate.getAttribute('aria-label'),
          ),
        ).toEqual(['Activar Escudo Arcano', 'Editar Escudo Arcano']);
      });

      it('disables both actions while a change is in flight', () => {
        const root = render('ACTIVE', { view, busy: true });

        expect(button(root, 'Pausando')?.disabled).toBe(true);
        expect(button(root, 'Editar')?.disabled).toBe(true);
      });

      it('shows no actions at all when read-only', () => {
        const root = render('ACTIVE', { view, readOnly: true });

        expect(root.querySelectorAll('button').length).toBe(0);
        expect(root.textContent).toContain('Escudo Arcano');
      });
    });
  }
});
