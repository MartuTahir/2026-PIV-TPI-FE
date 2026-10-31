import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChestResponse } from '../../data-access/chest.models';
import { ChestEditorComponent } from './chest-editor.component';

describe('ChestEditorComponent', () => {
  let fixture: ComponentFixture<ChestEditorComponent>;
  let component: ChestEditorComponent;

  const text = (): string =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestEditorComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'c-prog4');
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders all four stepper steps and the preview', () => {
    fixture.detectChanges();

    const stepperText = text();
    expect(stepperText).toContain('Datos');
    expect(stepperText).toContain('Premios');
    expect(stepperText).toContain('Rarezas');
    expect(stepperText).toContain('Revisar');

    expect(host().querySelector('app-chest-step-data')).not.toBeNull();
    expect(host().querySelector('app-chest-preview')).not.toBeNull();
    expect(component.step()).toBe(0);
    expect(component.nextStepLabel()).toBe('Siguiente: Premios');
    expect(component.prevStepLabel()).toBe('Cancelar');
  });

  it('prevents advancing to step 1 when step 0 is invalid', () => {
    fixture.detectChanges();

    component.next();
    fixture.detectChanges();

    expect(component.step()).toBe(0);
    expect(component.dataStepTouched()).toBe(true);
    expect(text()).toContain('El nombre es obligatorio.');
  });

  it('advances to step 1 when step 0 is valid and allows going back', () => {
    fixture.detectChanges();

    component.patch({
      name: 'Cofre Épico',
      coinPrice: '100',
    });
    fixture.detectChanges();

    component.next();
    fixture.detectChanges();

    expect(component.step()).toBe(1);
    expect(component.prevStepLabel()).toBe('Volver a Datos');
    expect(component.nextStepLabel()).toBe('Siguiente: Rarezas');
    expect(text()).toContain('Acá vas a elegir los premios del cofre.');
    expect(text()).not.toContain('Task #');

    component.back();
    fixture.detectChanges();

    expect(component.step()).toBe(0);
    expect(component.value().name).toBe('Cofre Épico');
    expect(component.value().coinPrice).toBe('100');
  });

  it('emits cancelled when back is clicked on step 0', () => {
    let cancelled = false;
    component.cancelled.subscribe(() => {
      cancelled = true;
    });

    fixture.detectChanges();
    component.back();

    expect(cancelled).toBe(true);
  });

  it('prevents direct navigation to subsequent steps when step 0 is invalid', () => {
    fixture.detectChanges();

    component.goTo(2);
    fixture.detectChanges();

    expect(component.step()).toBe(0);
    expect(component.dataStepTouched()).toBe(true);
  });

  it('tracks isDirty correctly when fields change', () => {
    fixture.detectChanges();
    expect(component.isDirty()).toBe(false);

    component.patch({ name: 'Nuevo Nombre' });
    fixture.detectChanges();
    expect(component.isDirty()).toBe(true);

    component.patch({ name: '' });
    fixture.detectChanges();
    expect(component.isDirty()).toBe(false);
  });

  it('populates form and detects frozen status when editing an existing published chest', () => {
    const existingChest: ChestResponse = {
      chestId: 99,
      courseId: 'c-prog4',
      name: 'Cofre Antiguo',
      description: 'Publicado previamente',
      coinPrice: 300,
      showProbabilities: true,
      status: 'PUBLISHED',
      version: 2,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      prizes: [],
      warnings: [],
    };

    fixture.componentRef.setInput('initialChest', existingChest);
    fixture.detectChanges();

    expect(component.value().name).toBe('Cofre Antiguo');
    expect(component.value().coinPrice).toBe('300');
    expect(component.frozen()).toBe(true);
    expect(text()).toContain(
      'Los premios y pesos de rareza quedan fijos porque este cofre ya fue publicado.',
    );
  });
});
