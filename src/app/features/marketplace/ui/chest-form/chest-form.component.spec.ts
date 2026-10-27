import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChestRequest } from '../../data-access/chest.models';
import { ChestFormComponent, ChestOfferOption } from './chest-form.component';

const OFFERS: ChestOfferOption[] = [
  { id: 101, name: 'Escudo Simple', coinPrice: 50, itemType: 'SHIELD' },
  { id: 102, name: 'Vida Extra', coinPrice: 200, itemType: 'LIFE' },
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
