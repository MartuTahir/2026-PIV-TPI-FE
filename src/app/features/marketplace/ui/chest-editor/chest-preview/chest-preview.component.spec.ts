import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { emptyChestEditorForm } from '../../../data-access/chest-editor-form';
import { ChestPreviewComponent } from './chest-preview.component';

describe('ChestPreviewComponent', () => {
  let fixture: ComponentFixture<ChestPreviewComponent>;

  const text = (): string =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestPreviewComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChestPreviewComponent);
  });

  it('draws the icon picked in the form', () => {
    const art = (iconShape: number): string => {
      fixture.componentRef.setInput('form', { ...emptyChestEditorForm(), iconShape });
      fixture.detectChanges();
      return (
        (fixture.nativeElement as HTMLElement).querySelector('.chest-art-wrap svg')?.innerHTML ?? ''
      );
    };
    const classic = art(1);

    expect(classic).not.toBe('');
    expect(art(3)).not.toBe(classic);
  });

  it('renders fallback title and placeholder price when empty', () => {
    fixture.componentRef.setInput('form', emptyChestEditorForm());
    fixture.detectChanges();

    expect(text()).toContain('Vista previa');
    expect(text()).toContain('En vivo');
    expect(text()).toContain('Cofre sin nombre');
    expect(text()).toContain('—');
    expect(text()).toContain('Sin límite por alumno');
    expect(text()).toContain('Probabilidades visibles');
    expect(text()).toContain('Sin premios todavía');
  });

  it('renders customized name, price, description and limit text', () => {
    const form = {
      ...emptyChestEditorForm(),
      name: 'Cofre Legendario',
      description: 'Gran botín para los mejores estudiantes',
      coinPrice: '150',
      showProbabilities: false,
      limitEnabled: true,
      limitMax: '3',
      limitPeriod: 'WEEK' as const,
    };
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();

    expect(text()).toContain('Cofre Legendario');
    expect(text()).toContain('150 monedas');
    expect(text()).toContain('Gran botín para los mejores estudiantes');
    expect(text()).toContain('Hasta 3 por semana');
    expect(text()).toContain('Probabilidades ocultas');
  });

  it('renders prizes count when prizes are present', () => {
    const form = {
      ...emptyChestEditorForm(),
      name: 'Cofre con Premios',
      prizes: [
        { sourceOfferId: 101, rarity: 'COMMON' as const },
        { sourceOfferId: 102, rarity: 'RARE' as const },
      ],
    };
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();

    expect(text()).toContain('2 premios');
  });
});
