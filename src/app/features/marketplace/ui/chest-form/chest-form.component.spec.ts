import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChestOfferOption } from '../../data-access/chest-prize-offers';
import { ChestRequest, ChestResponse } from '../../data-access/chest.models';
import { ItemIconPickerComponent } from '../item-icon-picker/item-icon-picker.component';
import { ChestFormComponent } from './chest-form.component';

const AVAILABLE = { state: 'ACTIVE', soldOut: false, blockedReason: null } as const;
const OFFERS: ChestOfferOption[] = [
  { id: 101, name: 'Escudo Simple', coinPrice: 50, itemType: 'SHIELD', ...AVAILABLE },
  { id: 102, name: 'Vida Extra', coinPrice: 200, itemType: 'LIFE', ...AVAILABLE },
];

describe('ChestFormComponent', () => {
  let component: ChestFormComponent;
  let fixture: ComponentFixture<ChestFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestFormComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('availableOffers', OFFERS);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  function fillValidForm(): void {
    component.name.set('Cofre Bronce');
    component.coinPrice.set(100);
    component.prizes.set([
      {
        id: 1,
        sourceOfferId: 101,
        rarity: 'COMMON',
        suggestedRarity: 'COMMON',
        isCustomRarity: false,
      },
    ]);
  }

  it('allows resubmission after correcting a server validation error through the input', () => {
    fillValidForm();
    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();
    fixture.componentRef.setInput('serverErrors', { name: 'Name is too long' });
    fixture.detectChanges();
    expect(component.nameError()).toBe('Name is too long');

    const nameInput = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '.name-field input',
    )!;
    nameInput.value = 'Cofre corregido';
    nameInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    component.onSubmit();

    expect(component.nameError()).toBe('');
    expect(emitted.length).toBe(2);
    expect(emitted[1].name).toBe('Cofre corregido');

    fixture.componentRef.setInput('serverErrors', { name: 'Another validation error' });
    fixture.detectChanges();
    expect(component.nameError()).toBe('Another validation error');
  });

  it('blocks the submit when a rarity weight goes over the limit of tpi-market', () => {
    fillValidForm();
    component.weightRare.set(1001);
    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();
    expect(emitted.length).toBe(0);

    component.weightRare.set(1000);
    component.onSubmit();
    expect(emitted.length).toBe(1);
  });

  it('flags a price over the maximum before sending it', () => {
    fillValidForm();
    component.coinPrice.set(1000000);
    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();
    expect(emitted.length).toBe(0);
    expect(component.priceError()).toBeTruthy();
  });

  for (const max of [null, 0, -1, 1.5, 1000, Number.NaN, Number.POSITIVE_INFINITY]) {
    it(`rejects an enabled purchase limit with invalid maximum ${max}`, () => {
      fillValidForm();
      component.limitEnabled.set(true);
      component.limitMax.set(max);
      const emitted: ChestRequest[] = [];
      component.save.subscribe(value => emitted.push(value));
      component.onSubmit();
      fixture.detectChanges();

      expect(emitted.length).toBe(0);
      expect(component.limitMaxError()).toBeTruthy();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        component.limitMaxError(),
      );

      component.limitMax.set(3);
      component.onSubmit();
      expect(emitted.length).toBe(1);
      expect(emitted[0].purchaseLimit).toEqual({ maxPerStudent: 3, period: 'DAY' });
    });
  }

  it('sends the classic chest by default and the icon of the chest it edits', () => {
    fillValidForm();
    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();
    expect(emitted[0].iconShape).toBe(1);
    expect(emitted[0].iconVariant).toBe('default');

    component.iconShape.set(5);
    component.iconVariant.set('amethyst');
    component.onSubmit();
    expect(emitted[1].iconShape).toBe(5);
    expect(emitted[1].iconVariant).toBe('amethyst');
  });

  it('sends the exact icon of the chest it edits when the professor does not touch it', () => {
    const initial: ChestResponse = {
      chestId: 1,
      courseId: 'course-1',
      name: 'Cofre',
      coinPrice: 100,
      status: 'DRAFT',
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      iconShape: 1,
      iconVariant: 'amber',
      prizes: [],
      warnings: [],
      createdAt: '2026-10-31T10:00:00',
      updatedAt: '2026-10-31T10:00:00',
      version: 2,
    };
    fixture.componentRef.setInput('initialChest', initial);
    fixture.detectChanges();
    fillValidForm();
    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));

    component.onSubmit();

    expect(emitted[0].iconShape).toBe(1);
    expect(emitted[0].iconVariant).toBe('amber');
  });

  it('offers the colours of the picked shape and drops a colour the new shape hides', () => {
    component.iconVariant.set('emerald');
    const picker = fixture.debugElement.query(By.directive(ItemIconPickerComponent))
      .componentInstance as ItemIconPickerComponent;

    picker.shapeSelect.emit(4);
    fixture.detectChanges();

    expect(component.iconShape()).toBe(4);
    expect(component.iconVariant()).toBe('default');
    expect(picker.variants()).not.toContain('emerald');
    expect(component.isDirty()).toBe(true);
  });

  it('only removes the purchase limit when the toggle is disabled', () => {
    fillValidForm();
    component.limitMax.set(0);
    component.limitEnabled.set(false);
    const emitted: ChestRequest[] = [];
    component.save.subscribe(value => emitted.push(value));
    component.onSubmit();
    expect(emitted[0].purchaseLimit).toBeNull();
  });

  it('initializes with default values for a new chest', () => {
    expect(component.name()).toBe('');
    expect(component.coinPrice()).toBeNull();
    expect(component.showProbabilities()).toBe(true);
    expect(component.weightCommon()).toBe(60);
    expect(component.weightRare()).toBe(25);
    expect(component.weightEpic()).toBe(12);
    expect(component.weightLegendary()).toBe(3);
    expect(component.prizes().length).toBe(0);
  });

  it('validates required fields before submitting', () => {
    const emitted: unknown[] = [];
    component.save.subscribe(val => emitted.push(val));

    // Submit while empty
    component.onSubmit();

    expect(component.nameError()).toBeTruthy();
    expect(component.priceError()).toBeTruthy();
    expect(component.prizesError()).toBeTruthy();
    expect(emitted.length).toBe(0);
  });

  it('allows adding a prize and emits valid payload on save', () => {
    const emitted: unknown[] = [];
    component.save.subscribe(val => emitted.push(val));

    component.name.set('Cofre Bronce');
    (component as unknown as { onPriceChange: (v: string) => void }).onPriceChange('100');
    (component as unknown as { addPrize: () => void }).addPrize();

    const prize = component.prizes()[0];
    (
      component as unknown as {
        onOfferSelected: (p: typeof prize, id: string) => void;
      }
    ).onOfferSelected(prize, '101');

    // Escudo Simple costs 50, chest price is 100 -> ratio 50/100 = 0.5 < 1 -> COMMON
    expect(prize.suggestedRarity).toBe('COMMON');
    expect(prize.rarity).toBe('COMMON');

    component.onSubmit();

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual({
      name: 'Cofre Bronce',
      description: null,
      coinPrice: 100,
      showProbabilities: true,
      iconShape: 1,
      iconVariant: 'default',
      rarityWeights: {
        common: 60,
        rare: 25,
        epic: 12,
        legendary: 3,
      },
      purchaseLimit: null,
      prizes: [
        {
          rewardKind: 'ITEM',
          sourceOfferId: 101,
          rarity: 'COMMON',
        },
      ],
    });
  });

  for (const status of ['PUBLISHED', 'DEACTIVATED', 'DRAFT'] as const) {
    it(`preserves frozen prize rarities when changing price in ${status}`, () => {
      fixture.componentRef.setInput('initialChest', {
        chestId: 10,
        courseId: 'course-1',
        name: 'Cofre Activo',
        coinPrice: 100,
        status,
        showProbabilities: true,
        rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
        prizes: [
          {
            prizeId: 1,
            rewardKind: 'ITEM',
            position: 0,
            rarity: 'COMMON',
            suggestedRarity: 'COMMON',
            probability: 100,
            sourceOfferId: 101,
            itemValue: 50,
            itemType: 'SHIELD',
            name: 'Escudo Simple',
          },
        ],
        warnings: [],
        createdAt: '',
        updatedAt: '',
        version: 2,
      });
      fixture.detectChanges();

      const emitted: ChestRequest[] = [];
      component.save.subscribe(value => emitted.push(value));
      (component as unknown as { onPriceChange: (v: string) => void }).onPriceChange('25');
      component.onSubmit();

      expect(component.isFrozen()).toBe(status !== 'DRAFT');
      expect(emitted[0].coinPrice).toBe(25);
      expect(emitted[0].prizes[0].rarity).toBe(status === 'DRAFT' ? 'EPIC' : 'COMMON');
      expect(emitted[0].rarityWeights).toEqual({ common: 60, rare: 25, epic: 12, legendary: 3 });
    });
  }

  it('shows the server warnings in its own words, naming the prize by its form position', () => {
    fixture.componentRef.setInput('initialChest', {
      chestId: 10,
      courseId: 'course-1',
      name: 'Cofre Borrador',
      coinPrice: 100,
      status: 'DRAFT',
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      prizes: [
        {
          prizeId: 1,
          rewardKind: 'ITEM',
          position: 0,
          rarity: 'COMMON',
          suggestedRarity: 'COMMON',
          probability: 50,
          sourceOfferId: 101,
          itemValue: 50,
          itemType: 'SHIELD',
          name: 'Escudo Simple',
        },
        {
          prizeId: 2,
          rewardKind: 'ITEM',
          position: 1,
          rarity: 'COMMON',
          suggestedRarity: 'EPIC',
          probability: 50,
          sourceOfferId: 999,
          itemValue: 300,
          itemType: 'LIFE',
          name: 'Poción Retirada',
        },
      ],
      warnings: [],
      createdAt: '',
      updatedAt: '',
      version: 2,
    });
    fixture.componentRef.setInput('serverWarnings', [
      { code: 'OFFER_SOLD_OUT', message: 'Mensaje del backend', prizePosition: 0 },
      { code: 'LIFE_PRIZE_AT_CAP', message: 'Mensaje del backend', prizePosition: 1 },
      { code: 'PRIZE_WORTH_MORE_THAN_CHEST', message: 'Mensaje del backend', prizePosition: 7 },
    ]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('La oferta de Escudo Simple está agotada');
    expect(text).toContain('pierde Poción Retirada si le sale.');
    expect(text).toContain('Un premio vale más que el cofre.');
    expect(text).not.toContain('Mensaje del backend');
  });
});
