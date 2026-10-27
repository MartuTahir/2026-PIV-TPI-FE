import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChestResponse } from '../../data-access/chest.models';
import { ChestManageCardComponent } from './chest-manage-card.component';

const MOCK_CHEST: ChestResponse = {
  chestId: 42,
  courseId: 'course-1',
  name: 'Cofre Legendario',
  description: 'Un cofre con grandes tesoros',
  coinPrice: 250,
  status: 'PUBLISHED',
  showProbabilities: true,
  rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
  purchaseLimit: { maxPerStudent: 2, period: 'DAY' },
  prizes: [
    {
      prizeId: 1,
      rewardKind: 'ITEM',
      position: 0,
      rarity: 'COMMON',
      suggestedRarity: 'COMMON',
      probability: 60,
      sourceOfferId: 10,
      itemValue: 50,
      itemType: 'SHIELD',
      name: 'Escudo Básico',
    },
    {
      prizeId: 2,
      rewardKind: 'ITEM',
      position: 1,
      rarity: 'RARE',
      suggestedRarity: 'RARE',
      probability: 40,
      sourceOfferId: 11,
      itemValue: 200,
      itemType: 'LIFE',
      name: 'Poción de Vida',
    },
  ],
  warnings: [],
  createdAt: '2026-10-26T10:00:00Z',
  updatedAt: '2026-10-26T10:00:00Z',
  version: 1,
};

describe('ChestManageCardComponent', () => {
  let fixture: ComponentFixture<ChestManageCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestManageCardComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestManageCardComponent);
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('chest', MOCK_CHEST);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders the chest name and status badge', () => {
    expect(host().textContent).toContain('Cofre Legendario');
    expect(host().textContent).toContain('Publicado');
  });

  it('renders the coin price and prizes count', () => {
    expect(host().textContent).toContain('250');
    expect(host().textContent).toContain('2 premios');
  });

  it('shows no warnings badge when the chest has no warnings', () => {
    expect(host().textContent).not.toContain('aviso');
  });

  it('names the warnings badge with its count and plural', () => {
    const one = { code: 'AVERAGE_RETURN_ABOVE_PRICE', message: 'x' } as const;
    fixture.componentRef.setInput('chest', { ...MOCK_CHEST, warnings: [one] });
    fixture.detectChanges();
    expect(host().textContent).toContain('1 aviso');
    expect(host().textContent).not.toContain('1 avisos');

    fixture.componentRef.setInput('chest', { ...MOCK_CHEST, warnings: [one, one, one] });
    fixture.detectChanges();
    expect(host().textContent).toContain('3 avisos');
  });

  it('renders the purchase limit if set', () => {
    expect(host().textContent).toContain('Hasta 2 por estudiante (por día)');
  });

  it('links to the chest detail page', () => {
    const links = host().querySelectorAll<HTMLAnchorElement>('a[href]');
    const hrefs = Array.from(links).map(l => l.getAttribute('href'));
    expect(hrefs.some(h => h?.includes('/courses/course-1/market/chests/42'))).toBe(true);
  });
});
