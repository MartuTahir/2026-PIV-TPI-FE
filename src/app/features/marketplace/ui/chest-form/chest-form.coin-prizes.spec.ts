import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CHEST_COIN_PRIZES_ENABLED } from '../../data-access/chest-coin-prizes.flag';
import { ChestOfferOption } from '../../data-access/chest-prize-offers';
import { ChestRequest, ChestResponse } from '../../data-access/chest.models';
import { ChestFormComponent, PrizeFormEntry } from './chest-form.component';

/** Coins prizes in the classic chest form (DEC-035 H6), behind `chestCoinPrizesEnabled`. */
describe('ChestFormComponent coins prizes', () => {
  let component: ChestFormComponent;
  let fixture: ComponentFixture<ChestFormComponent>;

  const SHIELD: ChestOfferOption = {
    id: 101,
    name: 'Escudo Simple',
    coinPrice: 50,
    itemType: 'SHIELD',
    state: 'ACTIVE',
    soldOut: false,
    blockedReason: null,
  };

  /** The component's protected handlers, as the template calls them. */
  interface FormInternals {
    addPrize(): void;
    addCoinsPrize(): void;
    removePrize(id: number): void;
    onPriceChange(value: string): void;
    onOfferSelected(entry: PrizeFormEntry, id: string): void;
    onCoinAmountChange(entry: PrizeFormEntry, value: string): void;
    coinAmountErrors(): Record<number, string>;
    prizeProbabilities(): Record<number, string>;
  }

  const internals = (): FormInternals => component as unknown as FormInternals;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const addCoinsButton = (): HTMLButtonElement | null =>
    host().querySelector<HTMLButtonElement>('.add-coins-prize button');

  function setUp(enabled: boolean, offers: readonly ChestOfferOption[] = [SHIELD]): void {
    TestBed.configureTestingModule({
      imports: [ChestFormComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CHEST_COIN_PRIZES_ENABLED, useValue: enabled },
      ],
    });
    fixture = TestBed.createComponent(ChestFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('availableOffers', offers);
    fixture.detectChanges();
  }

  function savedChest(prizes: ChestResponse['prizes']): ChestResponse {
    return {
      chestId: 10,
      courseId: 'course-1',
      name: 'Cofre',
      coinPrice: 100,
      status: 'DRAFT',
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      prizes,
      warnings: [],
      createdAt: '',
      updatedAt: '',
      version: 1,
    };
  }

  const savedCoinsPrize: ChestResponse['prizes'][number] = {
    prizeId: 7,
    rewardKind: 'COINS',
    position: 0,
    rarity: 'EPIC',
    suggestedRarity: 'RARE',
    probability: 100,
    sourceOfferId: null as unknown as number,
    itemValue: 150,
    coinAmount: 150,
    itemType: null,
    name: '150 monedas',
  };

  /** Fills name and price, then adds one coins row with `amount`. */
  function addCoins(amount: string): PrizeFormEntry {
    component.name.set('Cofre de monedas');
    internals().onPriceChange('100');
    internals().addCoinsPrize();
    const entry = component.prizes().at(-1)!;
    internals().onCoinAmountChange(entry, amount);
    fixture.detectChanges();
    return component.prizes().find(p => p.id === entry.id)!;
  }

  function submit(): ChestRequest[] {
    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();
    fixture.detectChanges();
    return emitted;
  }

  afterEach(() => TestBed.resetTestingModule());

  describe('with the flag off', () => {
    beforeEach(() => setUp(false));

    it('does not offer coins prizes', () => {
      expect(addCoinsButton()).toBeNull();
      internals().addCoinsPrize();
      expect(component.prizes()).toEqual([]);
    });

    it('still shows a saved coins prize as coins and sends it back unchanged', () => {
      fixture.componentRef.setInput('initialChest', savedChest([savedCoinsPrize]));
      fixture.detectChanges();

      expect(host().querySelector('.coin-amount-field input')).not.toBeNull();
      expect(host().querySelector('.offer-col select')).toBeNull();
      expect(submit()[0].prizes).toEqual([
        { rewardKind: 'COINS', coinAmount: 150, rarity: 'EPIC' },
      ]);
    });
  });

  describe('with the flag on', () => {
    beforeEach(() => setUp(true));

    it('adds a coins row with an amount field and a coin instead of the offer select', () => {
      addCoinsButton()!.click();
      fixture.detectChanges();

      expect(component.prizes()[0].kind).toBe('COINS');
      const row = host().querySelector('.prize-row')!;
      expect(row.querySelector('.coin-amount-field input')).not.toBeNull();
      expect(row.querySelector('select[aria-label="Oferta"]')).toBeNull();
      expect(host().textContent).toContain('Agregar premio de monedas');
      expect(host().querySelector('thead th')!.textContent.trim()).toBe('Premio');
    });

    it('keeps the coins button enabled when the course has no offer to give', () => {
      TestBed.resetTestingModule();
      setUp(true, []);

      expect(addCoinsButton()!.disabled).toBe(false);
    });

    it('sends a coins prize without an offer, next to the item prizes', () => {
      const coins = addCoins('120');
      internals().addPrize();
      internals().onOfferSelected(component.prizes().at(-1)!, '101');
      internals().addPrize(); // an item row without an offer is left out

      expect(coins.suggestedRarity).toBe('RARE');
      expect(submit()[0].prizes).toEqual([
        { rewardKind: 'COINS', coinAmount: 120, rarity: 'RARE' },
        { rewardKind: 'ITEM', sourceOfferId: 101, rarity: 'COMMON' },
      ]);
    });

    it('counts a chest with only coins prizes as one with prizes', () => {
      addCoins('20');

      const emitted = submit();
      expect(component.prizesError()).toBe('');
      expect(emitted.length).toBe(1);
    });

    for (const amount of ['', '0']) {
      it(`blocks the submit when the amount is "${amount}"`, () => {
        const entry = addCoins(amount);

        expect(submit().length).toBe(0);
        expect(internals().coinAmountErrors()[entry.id]).toBe(
          'Ingresá un número entero de 1 a 999.999.',
        );
        expect(host().textContent).toContain('Ingresá un número entero de 1 a 999.999.');
      });
    }

    it('limits the amount field to the digits of the market maximum', () => {
      addCoins('');
      const input = host().querySelector<HTMLInputElement>('.coin-amount-field input')!;

      expect(input.maxLength).toBe(6);
    });

    it('suggests the rarity from the amount and the price, as tpi-market does', () => {
      const entry = addCoins('200');
      expect(entry.suggestedRarity).toBe('EPIC');
      expect(entry.rarity).toBe('EPIC');

      internals().onPriceChange('1000');
      expect(component.prizes()[0].rarity).toBe('COMMON');
    });

    it('gives a coins row its share of the draw', () => {
      const entry = addCoins('150');

      expect(internals().prizeProbabilities()[entry.id]).not.toBe('-');
    });

    it('marks the row when the market refuses its amount or coins prizes', () => {
      internals().addPrize(); // not sent, so the coins row is prizes[0]
      const entry = addCoins('150');

      fixture.componentRef.setInput('serverErrors', { 'prizes[0].coin_amount': 'backend' });
      fixture.detectChanges();
      expect(internals().coinAmountErrors()[entry.id]).toBe(
        'Ingresá un número entero de 1 a 999.999.',
      );

      fixture.componentRef.setInput('serverErrors', { 'prizes[0].reward_kind': 'backend' });
      fixture.detectChanges();
      expect(internals().coinAmountErrors()[entry.id]).toContain(
        'Los premios de monedas todavía no están habilitados',
      );
      expect(host().textContent).not.toContain('backend');
    });

    it('loads a saved coins prize as a coins row and keeps its custom rarity', () => {
      fixture.componentRef.setInput(
        'initialChest',
        savedChest([
          savedCoinsPrize,
          {
            ...savedCoinsPrize,
            prizeId: 8,
            position: 1,
            rewardKind: 'ITEM',
            rarity: 'COMMON',
            suggestedRarity: 'COMMON',
            sourceOfferId: 101,
            itemValue: 50,
            coinAmount: null,
            itemType: 'SHIELD',
            name: 'Escudo Simple',
          },
        ]),
      );
      fixture.detectChanges();

      const [coins, item] = component.prizes();
      expect(coins).toEqual(
        expect.objectContaining({
          kind: 'COINS',
          coinAmount: 150,
          sourceOfferId: null,
          isCustomRarity: true,
        }),
      );
      expect(item).toEqual(expect.objectContaining({ kind: 'ITEM', sourceOfferId: 101 }));
      expect(host().querySelector<HTMLInputElement>('.coin-amount-field input')!.value).toBe('150');
    });

    it('names a coins prize by its amount in the server warnings', () => {
      addCoins('1500');
      fixture.componentRef.setInput('serverWarnings', [
        { code: 'OFFER_SOLD_OUT', message: 'Mensaje del backend', prizePosition: 0 },
      ]);
      fixture.detectChanges();

      expect(host().textContent).toContain('1.500 monedas');
    });

    it('removes a coins row', () => {
      const entry = addCoins('150');
      internals().removePrize(entry.id);

      expect(component.prizes()).toEqual([]);
    });
  });
});
