import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ChestStudentPrize } from '../../data-access/chest.models';
import { ChestPrizeCardComponent } from './chest-prize-card.component';

describe('ChestPrizeCardComponent', () => {
  let fixture: ComponentFixture<ChestPrizeCardComponent>;

  const mockPrize: ChestStudentPrize = {
    prizeId: 10,
    rewardKind: 'ITEM',
    rarity: 'EPIC',
    probability: 12.5,
    itemType: 'SHIELD',
    name: 'Escudo del Fénix',
    description: 'Bloquea hasta dos intentos fallidos',
    iconShape: 2,
    iconVariant: 'default',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestPrizeCardComponent],
      providers: [
        provideFakeI18n({
          'marketplace.chests.rarity.EPIC': 'Épico',
          'marketplace.chests.student.probabilitiesHidden': 'Probabilidades ocultas por el docente',
          'marketplace.chests.student.probabilitiesHiddenHint':
            'El docente configuró este cofre para no mostrar las probabilidades exactas.',
        }),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestPrizeCardComponent);
    fixture.componentRef.setInput('prize', mockPrize);
    fixture.detectChanges();
  });

  it('renders prize details and formatted probability', () => {
    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? '';
    expect(text).toContain('Escudo del Fénix');
    expect(text).toContain('Épico');
    expect(text).toContain('12,5 %');
    expect(text).toContain('Bloquea hasta dos intentos fallidos');
  });

  it('hides probability when showProbability is false', () => {
    fixture.componentRef.setInput('showProbability', false);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? '';
    expect(text).toContain('Probabilidades ocultas por el docente');
    expect(text).not.toContain('12,5');
  });
});
