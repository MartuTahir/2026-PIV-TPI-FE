import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ItemType } from '../../../../data-access/catalog-manage.models';
import {
  ChestEditorFormValue,
  ChestEditorPrize,
  MAX_CHEST_PRIZES,
  emptyChestEditorForm,
} from '../../../../data-access/chest-editor-form';
import { ChestOfferOption } from '../../../../data-access/chest-prize-offers';
import { ChestPickerOffer, ChestStepPrizesComponent } from './chest-step-prizes.component';

/** A course offer of the grid; the view repeats what the catalog card would show. */
function pickerOffer(id: number, overrides: Partial<ChestOfferOption> = {}): ChestPickerOffer {
  const option: ChestOfferOption = {
    id,
    name: `Oferta ${id}`,
    coinPrice: 50,
    itemType: 'SHIELD',
    state: 'ACTIVE',
    soldOut: false,
    blockedReason: null,
    ...overrides,
  };
  return {
    option,
    view: {
      id,
      name: option.name,
      typeLabel: option.itemType,
      effect: '',
      price: option.coinPrice,
      tone: 'primary',
      kind: 'shield',
      tier: 1,
      variant: 'default',
      state: option.state,
      statusLabel: option.state,
      paused: option.state !== 'ACTIVE',
      stock: { text: 'Stock ilimitado', urgent: false },
      sold: '0 vendidas',
      publicationExpiry: null,
      facts: [],
    },
  };
}

function prize(id: number, sourceOfferId: number): ChestEditorPrize {
  return { id, sourceOfferId, rarity: 'COMMON', suggestedRarity: 'COMMON', isCustomRarity: false };
}

describe('ChestStepPrizesComponent (#14154)', () => {
  let fixture: ComponentFixture<ChestStepPrizesComponent>;
  let component: ChestStepPrizesComponent;
  let toggled: number[];

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ');
  const cards = (): HTMLElement[] => Array.from(host().querySelectorAll<HTMLElement>('.offer'));
  const cardButton = (card: HTMLElement): HTMLButtonElement =>
    card.querySelector<HTMLButtonElement>('button[data-offer]')!;
  const form = (overrides: Partial<ChestEditorFormValue> = {}): ChestEditorFormValue => ({
    ...emptyChestEditorForm(),
    name: 'Cofre',
    coinPrice: '100',
    ...overrides,
  });

  const render = (
    offers: readonly ChestPickerOffer[],
    value: ChestEditorFormValue = form(),
  ): void => {
    fixture.componentRef.setInput('offers', offers);
    fixture.componentRef.setInput('form', value);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestStepPrizesComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestStepPrizesComponent);
    component = fixture.componentInstance;
    toggled = [];
    component.offerToggled.subscribe(id => toggled.push(id));
  });

  it('shows six offers per page and pages through the rest', () => {
    render(Array.from({ length: 8 }, (_, i) => pickerOffer(i + 1)));

    expect(cards()).toHaveLength(6);
    expect(host().querySelector('generic-pagination')).not.toBeNull();

    component.page.set(1);
    fixture.detectChanges();

    expect(cards()).toHaveLength(2);
    expect(text()).toContain('Oferta 7');
  });

  it('hides the pager when every offer fits on one page', () => {
    render([pickerOffer(1), pickerOffer(2)]);

    expect(host().querySelector('generic-pagination')).toBeNull();
  });

  it('adds an offer on click', () => {
    render([pickerOffer(1)]);

    const button = cardButton(cards()[0]);
    expect(button.textContent).toContain('Agregar');
    expect(button.getAttribute('aria-label')).toBe('Agregar Oferta 1 a los premios');

    button.click();

    expect(toggled).toEqual([1]);
  });

  it('offers "Quitar" on an offer that already is a prize, and marks the card', () => {
    render([pickerOffer(1)], form({ prizes: [prize(1, 1)] }));

    const [card] = cards();
    expect(card.classList).toContain('is-selected');
    expect(cardButton(card).textContent).toContain('Quitar');
    expect(cardButton(card).getAttribute('aria-label')).toBe('Quitar Oferta 1 de los premios');
  });

  it('says what the step is for, with its help beside the text and not inside it', () => {
    render([pickerOffer(1)]);

    const intro = host().querySelector('.step-intro')!;
    const help = host().querySelector<HTMLButtonElement>('.title-row app-help-hint button')!;
    expect(intro.textContent).toContain('Elegí los premios');
    expect(help.getAttribute('aria-label')).toBe('Ayuda: Premios del cofre');
    expect(intro.contains(help)).toBe(false);
  });

  it('does not show on the card the rarity the offer would get (US-14145 #14228)', () => {
    render([pickerOffer(1, { coinPrice: 300 })]);

    expect(text()).not.toContain('Rareza sugerida');
  });

  describe('keyboard in the grid (#14228)', () => {
    const press = (target: HTMLElement, key: string): void => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };
    const buttons = (): HTMLButtonElement[] => cards().map(cardButton);
    const tabStops = (): HTMLButtonElement[] =>
      buttons().filter(button => button.tabIndex === 0 && !button.disabled);

    it('puts one Tab stop in the grid, and the arrows go from offer to offer', () => {
      render([pickerOffer(1), pickerOffer(2), pickerOffer(3)]);
      // One offer per row, so ↓ goes to the next one.
      component.viewMode.set('list');
      fixture.detectChanges();

      expect(tabStops()).toEqual([buttons()[0]]);
      expect(buttons()[0].getAttribute('aria-describedby')).toBeTruthy();

      buttons()[0].focus();
      press(buttons()[0], 'ArrowDown');
      expect(document.activeElement).toBe(buttons()[1]);
      press(buttons()[1], 'ArrowRight');
      expect(document.activeElement).toBe(buttons()[2]);
      // The last offer: the focus stays.
      press(buttons()[2], 'ArrowDown');
      expect(document.activeElement).toBe(buttons()[2]);
      press(buttons()[2], 'Home');
      expect(document.activeElement).toBe(buttons()[0]);
      press(buttons()[0], 'End');
      expect(document.activeElement).toBe(buttons()[2]);

      // Tab comes back to the offer the keyboard was last on.
      fixture.detectChanges();
      expect(tabStops()).toEqual([buttons()[2]]);
    });

    it('skips an offer that cannot be picked', () => {
      render([pickerOffer(1), pickerOffer(2, { blockedReason: 'TTL_BOOST' }), pickerOffer(3)]);
      component.viewMode.set('list');
      fixture.detectChanges();

      buttons()[0].focus();
      press(buttons()[0], 'ArrowDown');
      expect(document.activeElement).toBe(buttons()[2]);
    });

    it('adds the offer in focus with its button, as Enter does', () => {
      render([pickerOffer(1), pickerOffer(2)]);

      cardButton(cards()[1]).click();

      expect(toggled).toEqual([2]);
    });

    it('picks the cards with ← and the list with → on the view toggle, with one Tab stop', () => {
      localStorage.removeItem('tpi.view.marketplace.chestPrizes');
      render([pickerOffer(1)]);
      const options = (): HTMLButtonElement[] =>
        Array.from(host().querySelectorAll<HTMLButtonElement>('generic-view-toggle button'));
      fixture.detectChanges();
      expect(options().map(option => option.tabIndex)).toEqual([0, -1]);

      options()[0].focus();
      press(options()[0], 'ArrowRight');
      fixture.detectChanges();
      expect(component.viewMode()).toBe('list');
      expect(document.activeElement).toBe(options()[1]);
      expect(options().map(option => option.tabIndex)).toEqual([-1, 0]);

      press(options()[1], 'ArrowLeft');
      fixture.detectChanges();
      expect(component.viewMode()).toBe('cards');
      expect(document.activeElement).toBe(options()[0]);
      localStorage.removeItem('tpi.view.marketplace.chestPrizes');
    });
  });

  describe('cards or list (US-14145 #14228)', () => {
    const storageKey = 'tpi.view.marketplace.chestPrizes';
    const toggle = (index: 0 | 1): void => {
      host().querySelectorAll<HTMLButtonElement>('generic-view-toggle button')[index].click();
      fixture.detectChanges();
    };
    const offerCards = (): HTMLElement[] =>
      Array.from(host().querySelectorAll<HTMLElement>('.offer .tpi-offer-card'));

    beforeEach(() => localStorage.removeItem(storageKey));
    afterEach(() => localStorage.removeItem(storageKey));

    it('starts with the cards and switches to one offer per row', () => {
      render([pickerOffer(1), pickerOffer(2)]);
      expect(host().querySelector('.offer-grid')!.classList).not.toContain('is-list');
      expect(offerCards().every(card => !card.classList.contains('tpi-offer-list'))).toBe(true);

      toggle(1);

      expect(host().querySelector('.offer-grid')!.classList).toContain('is-list');
      expect(offerCards().every(card => card.classList.contains('tpi-offer-list'))).toBe(true);
      expect(localStorage.getItem(storageKey)).toBe('list');
    });

    it('opens with the view the professor chose last time', () => {
      localStorage.setItem(storageKey, 'list');
      // The view is read when the step is created: a new step, without the one of `beforeEach`.
      fixture.destroy();
      fixture = TestBed.createComponent(ChestStepPrizesComponent);

      render([pickerOffer(1)]);

      expect(host().querySelector('.offer-grid')!.classList).toContain('is-list');
    });
  });

  describe('offers that cannot be prizes (US-14145 BDD 2)', () => {
    it('shows a boost by duration disabled, with the reason as text', () => {
      render([pickerOffer(1, { itemType: 'BOOST_XP', blockedReason: 'TTL_BOOST' })]);

      const [card] = cards();
      expect(card.classList).toContain('is-blocked');
      expect(cardButton(card).disabled).toBe(true);
      expect(card.textContent).toContain('No se puede elegir: boost por tiempo.');
      expect(card.textContent).not.toContain('Rareza sugerida');

      cardButton(card).click();
      expect(toggled).toEqual([]);
    });

    it('shows an incomplete offer disabled, with its reason', () => {
      render([pickerOffer(1, { blockedReason: 'INCOMPLETE' })]);

      expect(cardButton(cards()[0]).disabled).toBe(true);
      expect(text()).toContain('No se puede elegir: configuración incompleta.');
    });

    it('lets a saved prize of a blocked offer be taken out', () => {
      render(
        [pickerOffer(1, { itemType: 'BOOST_XP', blockedReason: 'TTL_BOOST' })],
        form({ prizes: [prize(1, 1)] }),
      );

      const button = cardButton(cards()[0]);
      expect(button.disabled).toBe(false);
      button.click();
      expect(toggled).toEqual([1]);
    });

    it('says the saved copy stays when the offer itself cannot be picked anew', () => {
      fixture.componentRef.setInput('keptOfferIds', new Set([1]));
      render(
        [pickerOffer(1, { itemType: 'BOOST_XP', blockedReason: 'TTL_BOOST' })],
        form({ prizes: [prize(1, 1)] }),
      );

      const [card] = cards();
      expect(card.classList).not.toContain('is-blocked');
      expect(card.textContent).toContain('Está en el cofre con su copia guardada.');
      expect(card.textContent).not.toContain('No se puede elegir');
      expect(cardButton(card).disabled).toBe(false);
    });

    it('says so when no offer of the course can be a prize', () => {
      fixture.componentRef.setInput('createOfferLink', ['/courses', 'c-1', 'market', 'publish']);
      render([pickerOffer(1, { blockedReason: 'TTL_BOOST' })]);

      expect(text()).toContain('Ninguna oferta del curso se puede dar como premio');
      expect(host().querySelector('a[href="/courses/c-1/market/publish"]')).not.toBeNull();
      expect(cards()).toHaveLength(1);
    });
  });

  it('keeps paused, expired and sold-out offers pickable', () => {
    render([
      pickerOffer(1, { state: 'INACTIVE' }),
      pickerOffer(2, { state: 'EXPIRED' }),
      pickerOffer(3, { soldOut: true }),
    ]);

    expect(cards().map(card => cardButton(card).disabled)).toEqual([false, false, false]);
  });

  it(`stops adding at ${MAX_CHEST_PRIZES} prizes but still takes them out`, () => {
    const prizes = Array.from({ length: MAX_CHEST_PRIZES }, (_, i) => prize(i + 1, i + 1));
    render([pickerOffer(1), pickerOffer(500)], form({ prizes }));

    const [picked, other] = cards();
    expect(cardButton(other).disabled).toBe(true);
    expect(cardButton(picked).disabled).toBe(false);
    expect(text()).toContain('Llegaste al máximo de 100 premios.');
  });

  it('says how many times a repeated offer is in a saved draft', () => {
    render([pickerOffer(1)], form({ prizes: [prize(1, 1), prize(2, 1)] }));

    expect(text()).toContain('Está 2 veces en el cofre.');
  });

  describe('filters', () => {
    const offers = (): ChestPickerOffer[] =>
      (
        [
          [1, 'Escudo básico', 'SHIELD'],
          [2, 'Vida extra', 'LIFE'],
          [3, 'Turbo XP', 'BOOST_XP'],
          [4, 'Escudo de examen', 'SHIELD'],
        ] as const
      ).map(([id, name, itemType]: readonly [number, string, ItemType]) =>
        pickerOffer(id, { name, itemType }),
      );

    it('filters by type', () => {
      render(offers());

      component.onTypeFilter('SHIELD');
      fixture.detectChanges();

      expect(cards().map(c => c.textContent?.includes('Escudo'))).toEqual([true, true]);
    });

    it('searches by name without caring about accents or case', () => {
      render(offers());

      component.onSearch('ESCUDO BASICO');
      fixture.detectChanges();

      expect(cards()).toHaveLength(1);
      expect(text()).toContain('Escudo básico');
    });

    it('goes back to the first page when the search changes', () => {
      render(Array.from({ length: 13 }, (_, i) => pickerOffer(i + 1)));
      component.page.set(2);

      component.onSearch('Oferta');
      fixture.detectChanges();

      expect(component.page()).toBe(0);
    });

    it('shows the filtered empty state and clears the filters from it', async () => {
      render(offers());

      component.onSearch('nada');
      fixture.detectChanges();

      expect(cards()).toHaveLength(0);
      expect(text()).toContain('No hay resultados con estos filtros');

      host().querySelector<HTMLButtonElement>('generic-empty-state generic-button button')!.click();
      fixture.detectChanges();

      expect(cards()).toHaveLength(4);
      expect(component.search()).toBe('');
      // The button leaves with the empty state: the keyboard goes on from the search.
      await fixture.whenStable();
      expect(document.activeElement).toBe(host().querySelector('generic-search-field input'));
    });
  });

  it('shows the empty state with a way to create an offer when the course has none', () => {
    fixture.componentRef.setInput('createOfferLink', ['/courses', 'c-1', 'market', 'publish']);
    render([]);

    expect(text()).toContain('El curso no tiene ofertas para dar como premio');
    expect(host().querySelector('a[href="/courses/c-1/market/publish"]')).not.toBeNull();
  });

  it('shows the error only once the step is touched', () => {
    render([pickerOffer(1)]);
    expect(host().querySelector('[data-step-error]')).toBeNull();

    fixture.componentRef.setInput('touched', true);
    fixture.detectChanges();

    expect(host().querySelector('[data-step-error]')?.textContent).toContain(
      'Elegí al menos un premio para el cofre.',
    );
  });

  it('names the saved prizes that have to be replaced', () => {
    fixture.componentRef.setInput('blockedPrizeNames', ['XP de fin de semana']);
    fixture.componentRef.setInput('touched', true);
    render([pickerOffer(1)], form({ prizes: [prize(1, 1)] }));

    expect(text()).toContain(
      'Quitá XP de fin de semana: los boosts por tiempo no pueden ser premio.',
    );
  });

  it('shows no grid in a published or deactivated chest, only the line that explains it', () => {
    fixture.componentRef.setInput('isFrozen', true);
    render([pickerOffer(1)], form({ prizes: [prize(1, 1)] }));

    expect(cards()).toHaveLength(0);
    expect(host().querySelector('[role="search"]')).toBeNull();
    expect(text()).toContain(
      'Los premios y pesos de rareza quedan fijos porque este cofre ya fue publicado.',
    );
  });
});
